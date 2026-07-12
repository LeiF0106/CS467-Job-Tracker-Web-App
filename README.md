# Job Tracker Web App

A lightweight web application designed for Computer Science students to manage internship and full-time job applications, track required technical skills, and organize networking contacts. 

Built for CS 467 (Capstone) - Summer 2026.

## 🛠️ Tech Stack
* **Frontend:** HTML5, CSS3, JavaScript
* **Backend:** Node.js, Express.js
* **Database:** SQLite (Local, serverless)

## ✨ Core Features
* **Job Management:** Track application statuses (e.g., Applied, Interviewing, Offer).
* **Skill Tracking:** Link specific technical skills (e.g., Python, Docker) to job postings to identify market trends and personal skill gaps.
* **Contact Management:** Organize networking contacts and associate them with specific companies.

## Endpoints

### Primary endpoint:

- `GET /`
- URL: `http://localhost:3000/`
- Response: serves the Job Tracker web app from `public/`

### Health endpoint:

- `GET /api/health`
- URL: `http://localhost:3000/api/health`

Expected health response:

```json
{
	"status": "ok",
	"message": "Success, the API is running."
}
```

### Register endpoint:
- `POST /register`
- URL: `http://localhost:3000/register`
- Body: `{"username": your-username, "password": your-password}`

Expected response:
```json
{
	"accessToken": your-access-token
}
```
You have to send the access token to subsequent requests in header like:
```json
{
	"Authorization": "Bearer your-access-token",
	"Content-Type": "application/json"
}
```

### Login endpoint:
- `POST /login`
- URL: `http://localhost:3000/login`
- Body: `{"username": your-username, "password": your-password}`

Expected response:
```json
{
	"accessToken": your-access-token
}
```
You have to send the access token to subsequent requests in header like:
```json
{
	"Authorization": "Bearer your-access-token",
	"Content-Type": "application/json"
}
```

### Logout endpoint:
- `GET /logout`
- URL: `http://localhost:3000/logout`

Expected response: `Logged out successfully.`

### Refresh endpoint:
- `POST /refresh`
- URL: `http://localhost:3000/refresh`

Expected response:
```json
{
	"accessToken": your-access-token
}
```
You have to send the access token to subsequent requests in header like:
```json
{
	"Authorization": "Bearer your-access-token",
	"Content-Type": "application/json"
}
```

### Jobs endpoints:
- `GET /api/jobs`
- URL: `http://localhost:3000/api/jobs`

Expected response: a JSON array of your job applications, newest first, with linked skills.

- `POST /api/jobs`
- URL: `http://localhost:3000/api/jobs`
- Body: `{"company": "Acme Analytics", "role": "Data Analyst Intern", "status": "Applied", "date_applied": "2026-06-11"}`

Expected response: the created job as JSON. `status` is optional and must be one of `Wishlist, Applied, Interviewing, Offer, Rejected` (defaults to `Applied`).

The SQLite database file (`database.sqlite`) is created automatically on first start.

## Commands to get started

To install dependencies:

```bash
npm install
```

To start the server:

```bash
npm start
```

To start the dev server (includes usage of `.env.example`):.

```bash
npm run dev
```

To shutdown the server:

```bash
Ctrl + C
```