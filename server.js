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
`);

// temp user until auth is wired to this table; routes use it via DEV_USER_ID
db.prepare(
	"INSERT OR IGNORE INTO users (id, username, password_hash) VALUES (1, 'dev', 'placeholder')"
).run();

app.use(express.static(path.join(__dirname, "public")));

const DEV_USER_ID = 1;
const STATUSES = ["Wishlist", "Applied", "Interviewing", "Offer", "Rejected"];

app.get("/api/jobs", (_req, res) => {
	const jobs = db.prepare(`
		SELECT j.*,
		       (SELECT GROUP_CONCAT(s.name, ', ')
		          FROM job_skills js
		          JOIN skills s ON s.id = js.skill_id
		         WHERE js.job_id = j.id) AS skills
		  FROM jobs j
		 WHERE j.user_id = ?
		 ORDER BY j.date_applied DESC, j.id DESC
	`).all(DEV_USER_ID);
	res.json(jobs);
});

app.post("/api/jobs", (req, res) => {
	const { company, role, status, date_applied, notes } = req.body || {};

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

	const job = db.prepare("SELECT * FROM jobs WHERE id = ?").get(result.lastInsertRowid);
	res.status(201).json(job);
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


app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});
