const express = require("express");
const app = express();
const PORT = process.env.PORT || 3000;

app.get("/", (_req, res) => {
	res.send("Server is running. Test the health status with GET /api/health");
});

app.get("/api/health", (_req, res) => {
	res.json({ status: "ok", message: "Success, the API is running." });
});

app.listen(PORT, () => {
	console.log(`Server running on http://localhost:${PORT}`);
});
