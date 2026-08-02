const express = require("express");
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require("path");
const Database = require("better-sqlite3");
const app = express();
const PORT = process.env.PORT || 3000;
const REFRESH_TOKEN_SECRET = process.env.REFRESH_TOKEN_SECRET || "cs467-refresh-token-secret"
const REFRESH_TOKEN_EXPIRATION = process.env.REFRESH_TOKEN_EXPIRATION || "7d"
const REFRESH_TOKEN_MAXAGE = process.env.REFRESH_TOKEN_MAXAGE ||  604800000  // 7d
const ACCESS_TOKEN_SECRET = process.env.ACCESS_TOKEN_SECRET ||  "cs467-access-token-secret"
const ACCESS_TOKEN_EXPIRATION = process.env.ACCESS_TOKEN_EXPIRATION ||  "15m"

app.use(express.json());
app.use(cookieParser());

const db = new Database(path.join(__dirname, "database.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON"); // off by default in SQLite

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company      TEXT NOT NULL,
  role         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'Applied'
               CHECK (status IN ('Wishlist','Applied','Interviewing','Offer','Rejected')),
  date_applied TEXT,
  notes        TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skills (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  comfort_level INTEGER NOT NULL DEFAULT 0 CHECK (comfort_level BETWEEN 0 AND 100),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS job_skills (
  job_id   INTEGER NOT NULL REFERENCES jobs(id)   ON DELETE CASCADE,
  skill_id INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  PRIMARY KEY (job_id, skill_id)
);

CREATE TABLE IF NOT EXISTS contacts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  title      TEXT,
  company    TEXT,
  email      TEXT,
  linkedin   TEXT,
  notes      TEXT,
  job_id     INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_user_date ON jobs (user_id, date_applied DESC);
CREATE INDEX IF NOT EXISTS idx_contacts_user_created ON contacts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contacts_job ON contacts (job_id);
CREATE INDEX IF NOT EXISTS idx_job_skills_skill ON job_skills (skill_id);
`);

// temp user until auth is wired to this table; routes use it via DEV_USER_ID
db.prepare(
	"INSERT OR IGNORE INTO users (id, username, password_hash) VALUES (1, 'dev', 'placeholder')"
).run();

app.use(express.static(path.join(__dirname, "public")));

const DEV_USER_ID = 1;
const STATUSES = ["Wishlist", "Applied", "Interviewing", "Offer", "Rejected"];

const getSkillsByJobId = (jobId) => db.prepare(`
	SELECT s.id, s.name
	FROM job_skills js
	JOIN skills s ON s.id = js.skill_id
	WHERE js.job_id = ?
	ORDER BY s.name ASC
`).all(jobId);

const getContactsByJobId = (jobId) => db.prepare(`
	SELECT id, name, title, company, email, linkedin
	FROM contacts
	WHERE job_id = ?
	ORDER BY created_at DESC, id DESC
`).all(jobId);

const getJobById = (jobId) => {
	const job = db.prepare(`
		SELECT *
		FROM jobs
		WHERE id = ? AND user_id = ?
	`).get(jobId, DEV_USER_ID);
	if (!job) return undefined;
	return {
		...job,
		skills: getSkillsByJobId(job.id)
	};
};

const getContactById = (contactId) => db.prepare(
	"SELECT * FROM contacts WHERE id = ? AND user_id = ?"
).get(contactId, DEV_USER_ID);

const normalizeNullableText = (value) => {
	if (value === undefined) {
		return undefined;
	}
	if (value === null) {
		return null;
	}
	const normalized = String(value).trim();
	return normalized === "" ? null : normalized;
};

app.get("/api/jobs", (_req, res) => {
	const jobs = db.prepare(`
		SELECT *
		FROM jobs
		WHERE user_id = ?
		ORDER BY date_applied DESC, id DESC
	`).all(DEV_USER_ID);
	const jobsWithSkills = jobs.map((job) => ({
		...job,
		skills: getSkillsByJobId(job.id),
		contacts: getContactsByJobId(job.id)
	}));
	res.json(jobsWithSkills);
});

app.post("/api/jobs", (_req, res) => {
	const { company, role, status, date_applied, notes } = _req.body || {};

	if (!company || !role) {
		return res.status(400).json({ error: "company and role are required" });
	}
	if (status && !STATUSES.includes(status)) {
		return res.status(400).json({ error: `status must be one of: ${STATUSES.join(", ")}` });
	}

	const result = db.prepare(`
		INSERT INTO jobs (user_id, company, role, status, date_applied, notes)
		VALUES (?, ?, ?, ?, ?, ?)
	`).run(DEV_USER_ID, company, role, status || "Applied", date_applied || null, notes || null);

	const job = getJobById(result.lastInsertRowid);
	res.status(201).json(job);
});

app.get("/api/jobs/:id", (_req, res) => {
	const job = getJobById(_req.params.id);
	if (!job) {
		return res.status(404).json({ error: "job not found" });
	}
	res.json(job);
});

app.put("/api/jobs/:id", (_req, res) => {
	const job = getJobById(_req.params.id);
	if (!job) {
		return res.status(404).json({ error: "job not found" });
	}

	const { company, role, status, date_applied, notes } = _req.body || {};
	const nextCompany = company === undefined ? job.company : String(company).trim();
	const nextRole = role === undefined ? job.role : String(role).trim();
	const nextStatus = status === undefined ? job.status : status;
	const nextDateApplied = date_applied === undefined ? job.date_applied : normalizeNullableText(date_applied);
	const nextNotes = notes === undefined ? job.notes : normalizeNullableText(notes);

	if (!nextCompany) {
		return res.status(400).json({ error: "company is required" });
	}
	if (!nextRole) {
		return res.status(400).json({ error: "role is required" });
	}
	if (nextStatus && !STATUSES.includes(nextStatus)) {
		return res.status(400).json({ error: `status must be one of: ${STATUSES.join(", ")}` });
	}

	db.prepare(`
		UPDATE jobs
		   SET company = ?, role = ?, status = ?, date_applied = ?, notes = ?
		 WHERE id = ? AND user_id = ?
	`).run(nextCompany, nextRole, nextStatus || "Applied", nextDateApplied, nextNotes, job.id, DEV_USER_ID);

	res.json(getJobById(job.id));
});

app.delete("/api/jobs/:id", (_req, res) => {
	const result = db.prepare("DELETE FROM jobs WHERE id = ? AND user_id = ?")
		.run(_req.params.id, DEV_USER_ID);
	if (result.changes === 0) {
		return res.status(404).json({ error: "job not found" });
	}
	res.status(204).end();
});

app.get("/api/contacts", (_req, res) => {
	const contacts = db.prepare(`
		SELECT c.*,
		       j.company AS job_company,
		       j.role AS job_role
		  FROM contacts c
		  LEFT JOIN jobs j ON j.id = c.job_id
		 WHERE c.user_id = ?
		 ORDER BY c.created_at DESC, c.id DESC
	`).all(DEV_USER_ID);
	res.json(contacts);
});

app.post("/api/contacts", (_req, res) => {
	const { name, title, company, email, linkedin, notes, job_id } = _req.body || {};

	if (!name || !String(name).trim()) {
		return res.status(400).json({ error: "name is required" });
	}

	if (job_id !== undefined && job_id !== null) {
		const linkedJob = getJobById(job_id);
		if (!linkedJob) {
			return res.status(400).json({ error: "job_id must reference an existing job" });
		}
	}

	const result = db.prepare(`
		INSERT INTO contacts (user_id, name, title, company, email, linkedin, notes, job_id)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)
	`).run(
		DEV_USER_ID,
		String(name).trim(),
		normalizeNullableText(title),
		normalizeNullableText(company),
		normalizeNullableText(email),
		normalizeNullableText(linkedin),
		normalizeNullableText(notes),
		job_id ?? null
	);

	res.status(201).json(getContactById(result.lastInsertRowid));
});

app.get("/api/contacts/:id", (_req, res) => {
	const contact = getContactById(_req.params.id);
	if (!contact) {
		return res.status(404).json({ error: "contact not found" });
	}
	res.json(contact);
});

app.put("/api/contacts/:id", (_req, res) => {
	const contact = getContactById(_req.params.id);
	if (!contact) {
		return res.status(404).json({ error: "contact not found" });
	}

	const { name, title, company, email, linkedin, notes, job_id } = _req.body || {};
	const nextName = name === undefined ? contact.name : String(name).trim();
	const nextTitle = title === undefined ? contact.title : normalizeNullableText(title);
	const nextCompany = company === undefined ? contact.company : normalizeNullableText(company);
	const nextEmail = email === undefined ? contact.email : normalizeNullableText(email);
	const nextLinkedin = linkedin === undefined ? contact.linkedin : normalizeNullableText(linkedin);
	const nextNotes = notes === undefined ? contact.notes : normalizeNullableText(notes);
	const nextJobId = job_id === undefined ? contact.job_id : job_id;

	if (!nextName) {
		return res.status(400).json({ error: "name is required" });
	}
	if (nextJobId !== null && nextJobId !== undefined) {
		const linkedJob = getJobById(nextJobId);
		if (!linkedJob) {
			return res.status(400).json({ error: "job_id must reference an existing job" });
		}
	}

	db.prepare(`
		UPDATE contacts
		   SET name = ?, title = ?, company = ?, email = ?, linkedin = ?, notes = ?, job_id = ?
		 WHERE id = ? AND user_id = ?
	`).run(
		nextName,
		nextTitle,
		nextCompany,
		nextEmail,
		nextLinkedin,
		nextNotes,
		nextJobId ?? null,
		contact.id,
		DEV_USER_ID
	);

	res.json(getContactById(contact.id));
});

app.delete("/api/contacts/:id", (_req, res) => {
	const result = db.prepare("DELETE FROM contacts WHERE id = ? AND user_id = ?")
		.run(_req.params.id, DEV_USER_ID);
	if (result.changes === 0) {
		return res.status(404).json({ error: "contact not found" });
	}
	res.status(204).end();
});

app.get("/api/skills", (_req, res) => {
	const skills = db.prepare(`
		SELECT s.id, s.name, s.comfort_level,
		       COUNT(js.job_id) AS demand
		  FROM skills s
		  LEFT JOIN job_skills js ON js.skill_id = s.id
		 WHERE s.user_id = ?
		 GROUP BY s.id
		 ORDER BY demand DESC, s.name ASC
	`).all(DEV_USER_ID);
	res.json(skills);
});

app.post("/api/skills", (req, res) => {
	const { name, comfort_level } = req.body || {};
	if (!name || !String(name).trim()) {
		return res.status(400).json({ error: "name is required" });
	}
	const level = comfort_level === undefined ? 0 : Number(comfort_level);
	if (!Number.isInteger(level) || level < 0 || level > 100) {
		return res.status(400).json({ error: "comfort_level must be an integer from 0 to 100" });
	}
	try {
		const result = db.prepare(
			"INSERT INTO skills (user_id, name, comfort_level) VALUES (?, ?, ?)"
		).run(DEV_USER_ID, String(name).trim(), level);
		const skill = db.prepare("SELECT * FROM skills WHERE id = ?").get(result.lastInsertRowid);
		res.status(201).json(skill);
	} catch (err) {
		if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
			return res.status(409).json({ error: "skill already exists" });
		}
		return res.status(500).json({ error: "server error" });
	}
});

app.get("/api/skills/:id", (req, res) => {
	const skill = db.prepare(`
		SELECT s.id, s.name, s.comfort_level,
		       COUNT(js.job_id) AS demand
		  FROM skills s
		  LEFT JOIN job_skills js ON js.skill_id = s.id
		 WHERE s.id = ? AND s.user_id = ?
		 GROUP BY s.id
	`).get(req.params.id, DEV_USER_ID);
	if (!skill) {
		return res.status(404).json({ error: "skill not found" });
	}
	res.json(skill);
});

app.put("/api/skills/:id", (req, res) => {
	const skill = db.prepare("SELECT * FROM skills WHERE id = ? AND user_id = ?")
		.get(req.params.id, DEV_USER_ID);
	if (!skill) {
		return res.status(404).json({ error: "skill not found" });
	}
	const { name, comfort_level } = req.body || {};
	const newName = name === undefined ? skill.name : String(name).trim();
	const newLevel = comfort_level === undefined ? skill.comfort_level : Number(comfort_level);
	if (!newName) {
		return res.status(400).json({ error: "name cannot be empty" });
	}
	if (!Number.isInteger(newLevel) || newLevel < 0 || newLevel > 100) {
		return res.status(400).json({ error: "comfort_level must be an integer from 0 to 100" });
	}
	try {
		db.prepare("UPDATE skills SET name = ?, comfort_level = ? WHERE id = ? AND user_id = ?")
			.run(newName, newLevel, skill.id, DEV_USER_ID);
	} catch (err) {
		if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
			return res.status(409).json({ error: "skill already exists" });
		}
		return res.status(500).json({ error: "server error" });
	}
	res.json(db.prepare("SELECT * FROM skills WHERE id = ?").get(skill.id));
});

app.delete("/api/skills/:id", (req, res) => {
	const result = db.prepare("DELETE FROM skills WHERE id = ? AND user_id = ?")
		.run(req.params.id, DEV_USER_ID);
	if (result.changes === 0) {
		return res.status(404).json({ error: "skill not found" });
	}
	res.status(204).end();
});

// Alternative implementation for adding a job-skill relationship.
// This version uses skill_id as input instead of skill name.
// It assumes the skill already exists in the skills table.
// If the skill_id does not exist, it returns a 404 error.
//
// Advantages:
// - Avoids name lookup before inserting into job_skills.
// - Uses IDs consistently with the relational database design.
// - Prevents ambiguity caused by skill names.
//
// Trade-off:
// - Cannot automatically create a new skill during relationship creation.
// - Requires frontend to create the skill first.
//
// Please review and decide which approach to use, then remove the unused implementation.
/*
app.post("/api/jobs/:id/skills", (req, res) => {
	const jobId = Number(req.params.id);
	const { skill_id } = req.body;
	if (!Number.isInteger(jobId)) {
		return res.status(400).json({ error: "invalid job id" });
	}
	if (!Number.isInteger(skill_id)) {
		return res.status(400).json({ error: "invalid skill id" });
	}
	const job = db.prepare(`
		SELECT id
		FROM jobs
		WHERE id = ?
		AND user_id = ?
	`).get(jobId, DEV_USER_ID);
	if (!job) {
		return res.status(404).json({ error: "job not found" });
	}
	const skill = db.prepare(`
		SELECT id, name
		FROM skills
		WHERE id = ?
		AND user_id = ?
	`).get(skill_id, DEV_USER_ID);
	if (!skill) {
		return res.status(404).json({ error: "skill not found" });
	}
	db.prepare(`
		INSERT OR IGNORE INTO job_skills
		(job_id, skill_id)
		VALUES (?, ?)
	`).run(jobId, skill_id);
	res.status(201).json(skill);
});
*/

app.post("/api/jobs/:id/skills", (req, res) => {
	const { name } = req.body || {};
	if (!name || !String(name).trim()) {
		return res.status(400).json({ error: "name is required" });
	}
	const job = db.prepare("SELECT id FROM jobs WHERE id = ? AND user_id = ?")
		.get(req.params.id, DEV_USER_ID);
	if (!job) {
		return res.status(404).json({ error: "job not found" });
	}
	// reuse the skill if the user already has it, otherwise create it, then link
	db.prepare("INSERT OR IGNORE INTO skills (user_id, name) VALUES (?, ?)")
		.run(DEV_USER_ID, String(name).trim());
	const skill = db.prepare("SELECT * FROM skills WHERE user_id = ? AND name = ?")
		.get(DEV_USER_ID, String(name).trim());
	db.prepare("INSERT OR IGNORE INTO job_skills (job_id, skill_id) VALUES (?, ?)")
		.run(job.id, skill.id);
	res.status(201).json(skill);
});

app.delete("/api/jobs/:jobId/skills/:skillId", (req, res) => {
	const job = db.prepare("SELECT id FROM jobs WHERE id = ? AND user_id = ?")
		.get(req.params.jobId, DEV_USER_ID);
	if (!job) {
		return res.status(404).json({ error: "job not found" });
	}
	const result = db.prepare("DELETE FROM job_skills WHERE job_id = ? AND skill_id = ?")
		.run(job.id, req.params.skillId);
	if (result.changes === 0) {
		return res.status(404).json({ error: "link not found" });
	}
	res.status(204).end();
});

app.put("/api/jobs/:jobId/skills", (req, res) => {
	const jobId = Number(req.params.jobId);
	const { skill_ids } = req.body;
	if (!Number.isInteger(jobId)) {
		return res.status(400).json({
			error: "invalid job id"
		});
	}
	if (!Array.isArray(skill_ids)) {
		return res.status(400).json({
			error: "skill_ids must be an array"
		});
	}
	const uniqueSkillIds = [...new Set(skill_ids)];
	const job = getJobById(jobId);
	if (!job) {
		return res.status(404).json({
			error: "job not found"
		});
	}
	if (uniqueSkillIds.length > 0) {
		const skills = db.prepare(`
			SELECT id
			FROM skills
			WHERE user_id = ?
			AND id IN (${uniqueSkillIds.map(() => "?").join(",")})
		`).all(
			DEV_USER_ID,
			...uniqueSkillIds
		);
		if (skills.length !== uniqueSkillIds.length) {
			return res.status(400).json({ error: "invalid skill id" });
		}
	}
	const currentSkillIds = job.skills.map(
		(skill) => skill.id
	);
	const skillsToAdd = uniqueSkillIds.filter(
		(id) => !currentSkillIds.includes(id)
	);
	const skillsToRemove = currentSkillIds.filter(
		(id) => !uniqueSkillIds.includes(id)
	);
	try {
		const updateSkills = db.transaction(() => {
			const remove = db.prepare(`
				DELETE FROM job_skills
				WHERE job_id = ?
				AND skill_id = ?
			`);
			for (const skillId of skillsToRemove) {
				remove.run(jobId, skillId);
			}
			const add = db.prepare(`
				INSERT OR IGNORE INTO job_skills
				(job_id, skill_id)
				VALUES (?, ?)
			`);
			for (const skillId of skillsToAdd) {
				add.run(jobId, skillId);
			}
		});
		updateSkills();
		res.json(getJobById(jobId));
	} catch (error) {
		console.error("Failed to update job skills:", error);
		res.status(500).json({ error: "failed to update skills" });
	}
});

app.get("/api/stats", (req, res) => {
	const stats = db.prepare(`
		SELECT COUNT(*) AS total,
		       COALESCE(SUM(status = 'Interviewing'), 0) AS interviewing,
		       COALESCE(SUM(status = 'Offer'), 0) AS offers,
		       COALESCE(SUM(status = 'Applied'), 0) AS applied
		  FROM jobs
		 WHERE user_id = ?
	`).get(DEV_USER_ID);
	res.json(stats);
});

// token middleware
const authenticateToken = (_req, res, next) => {
	// get token from header
	const authHeader = _req.headers['authorization'];
	const token = authHeader && authHeader.replace("Bearer ", "");
	if (!token) {
		return res.status(401).send("Unauthorized. No token provided")
	}
	// verify token
	const isVerified = jwt.verify(token, ACCESS_TOKEN_SECRET, (err, user) => {
		if (err) {
			return res.status(401).send("Token does not match or expired")
		}
		_req.user = user
		next()
	})
};

app.get("/", (_req, res) => {
	res.send("Server is running. Test the health status with GET /api/health");
});

app.get("/api/health", authenticateToken, (_req, res) => {
	res.json({ status: "ok", message: "Success, the API is running." });
});

const users = new Map();  // mock sqlite3 table
const refreshTokens = new Set();  // mock sqlite3 table

app.post("/register", async (_req, res) => {
	// extract username and password
	const {username, password} = _req.body;
	// hash pw
	const passwordHash = await bcrypt.hash(password, 10);
	// insert into sqlite3
	var userInsert = {"username": username, "password": passwordHash};
	users.set(username, userInsert);
	// create tokens
	const accessToken = jwt.sign({"username": username}, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRATION });
	const refreshToken = jwt.sign({"username": username}, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRATION });
	// save refresh token to sqlite3
	refreshTokens.add(refreshToken)
	// attach the refresh token cookie
	res.cookie("refreshToken", refreshToken, {
		httpOnly: true,
		secure: true,
		sameSite: "strict",
		maxAge: REFRESH_TOKEN_MAXAGE
	})
	res.status(200).json({ accessToken: accessToken });
});

app.post("/login", async (_req, res) => {
	if (!_req.body) {
		return res.status(401).send("No login credentials provided");
	}
	// extract username and password
	const {username, password} = _req.body;
	// get users from sqlite3
	if (users.has(username)) {
		const user = users.get(username)
		// check hash pw match
		if (await bcrypt.compare(password, user.password)) {
			// success. create tokens
			const accessToken = jwt.sign({"username": username}, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRATION });
			const refreshToken = jwt.sign({"username": username}, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRATION });
			// save refresh token to sqlite3
			refreshTokens.add(refreshToken)
			// attach the refresh token cookie
			res.cookie("refreshToken", refreshToken, {
				httpOnly: true,
				secure: true,
				sameSite: "strict",
				maxAge: REFRESH_TOKEN_MAXAGE
			})
			return res.status(200).json({ accessToken: accessToken });
		} else {
			return res.status(401).send("Incorrect password. Try again");
		}
	} else {
		return res.status(401).send('Username not found');
	}
});

app.get("/logout", (_req, res) => {
	// extract refresh token
	var refreshToken = _req.cookies.refreshToken;
	// remove from sqlite3
	if (refreshTokens.has(refreshToken)) {
		refreshTokens.delete(refreshToken);
	}
	// clear refresh cookie
	res.clearCookie("refreshToken");
	return res.status(200).send("Logged out successfully.")
});

app.post("/refresh", (_req, res) => {
	// extract refresh token
	var refreshToken = _req.cookies.refreshToken;
	if (!refreshToken || !refreshTokens.has(refreshToken)) {
		return res.status(401).send("Missing refresh token. Please re-login.");
	}
	const isVerified = jwt.verify(refreshToken, REFRESH_TOKEN_SECRET, (err, user) => {
		if (err) {
			return res.status(401).send("Refresh token does not match");
		} else {
			// create new access token
			const accessToken = jwt.sign({"username": user.username}, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRATION });
			return res.status(200).json({ accessToken: accessToken});
		}
	})
});


// ======================================================
// TEMP DEV SAMPLE DATA CREATIOIN
// This code will create sample data in the database.
// Uncomment this section for frontend review/testing.
// Comment out when:
//     Sample data is not needed.
//     Sample data is already created.
// ======================================================
/*

// Create sample skills
const sampleSkills = [
	[1, "Python", 85],
	[1, "JavaScript", 78],
	[1, "SQL", 72],
	[1, "React", 70],
	[1, "CSS", 65],
	[1, "Docker", 55],
	[1, "AWS", 45],
	[1, "Tableau", 60],
];

const insertSkill = db.prepare(`
	INSERT INTO skills (user_id, name, comfort_level)
	VALUES (?, ?, ?)
`);

for (const skill of sampleSkills) {
	insertSkill.run(...skill);
}

// Create sample jobs
const sampleJobs = [
	[
		1,
		"Northwind Tech",
		"Software Engineer Intern",
		"Interviewing",
		"2026-06-18"
	],
	[
		1,
		"Acme Analytics",
		"Data Analyst Intern",
		"Applied",
		"2026-06-11"
	],
	[
		1,
		"Cloudpeak Systems",
		"Frontend Developer Intern",
		"Offer",
		"2026-06-04"
	],
];

const insertJob = db.prepare(`
	INSERT INTO jobs (
		user_id,
		company,
		role,
		status,
		date_applied
	)
	VALUES (?, ?, ?, ?, ?)
`);

for (const job of sampleJobs) {
	insertJob.run(...job);
}

// Create job-skill relationships
const sampleJobSkills = [
	[1, 1], // Northwind Tech - Python
	[1, 6], // Northwind Tech - Docker
	[1, 7], // Northwind Tech - AWS

	[2, 3], // Acme Analytics - SQL
	[2, 1], // Acme Analytics - Python
	[2, 8], // Acme Analytics - Tableau

	[3, 2], // Cloudpeak Systems - JavaScript
	[3, 4], // Cloudpeak Systems - React
	[3, 5], // Cloudpeak Systems - CSS
];

const insertJobSkill = db.prepare(`
	INSERT INTO job_skills (job_id, skill_id)
	VALUES (?, ?)
`);

for (const relation of sampleJobSkills) {
	insertJobSkill.run(...relation);
}

// Create sample contacts
const sampleContacts = [
	[
		1,
		"John Smith",
		"Senior Engineer",
		"Northwind Tech",
		"john.smith@northwindtech.com",
		"linkedin.com/in/johnsmith",
		"Met at campus career fair. Offered to refer.",
		1
	],
	[
		1,
		"Jane Doe",
		"Recruiting Manager",
		"Acme Analytics",
		"jane.doe@acmeanalytics.com",
		"linkedin.com/in/janedoe",
		"Reached out via LinkedIn. Very responsive.",
		2
	],
	[
		1,
		"James Brown",
		"Engineering Lead",
		"Cloudpeak Systems",
		"james.brown@cloudpeak.io",
		"linkedin.com/in/jamesbrown",
		"Alumni connection through university network.",
		3
	],
];

const insertContact = db.prepare(`
	INSERT INTO contacts (
		user_id,
		name,
		title,
		company,
		email,
		linkedin,
		notes,
		job_id
	)
	VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

for (const contact of sampleContacts) {
	insertContact.run(...contact);
}

*/
// ======================================================
// END TEMP DEV SAMPLE DATA CREATION
// ======================================================


app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});