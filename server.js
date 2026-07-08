const express = require("express");
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// token middleware
const authenticateToken = (_req, res, next) => {
	// get token from header
	const authHeader = _req.headers['authorization'];
	const token = authHeader && authHeader.replace("Bearer ", "");
	if (!token) {
		return res.status(401).send("Unauthorized. No token provided")
	}
	// verify token
	const isVerified = jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
		if (err) {
			return res.status(401).send("Token does not match")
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

const users = new Map();  // mock sqlite3 db

app.post("/register", async (_req, res) => {
	// extract username and password
	const {username, password} = _req.body;
	// hash pw
	const passwordHash = await bcrypt.hash(password, 10);
	// insert into sqlite3
	var userInsert = {"username": username, "password": passwordHash};
	users.set(username, userInsert);
	// create token
	const token = jwt.sign({"username": username}, process.env.JWT_SECRET);
	res.status(200).json(token);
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
			// success. create token
			const token = jwt.sign({"username": username}, process.env.JWT_SECRET);
			return res.status(200).json(token);
		} else {
			return res.status(401).send("Incorrect password. Try again");
		}
	} else {
		return res.status(401).send('Username not found');
	}
});


app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});
