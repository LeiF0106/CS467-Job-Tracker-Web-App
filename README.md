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

Primary endpoint:

- `GET /`
- URL: `http://localhost:3000/`
- Response: `Server is running. Test the health status with GET /api/health`

Health endpoint:

- `GET /api/health`
- URL: `http://localhost:3000/api/health`

Expected health response:

```json
{
	"status": "ok",
	"message": "Success, the API is running."
}
```

## Commands to get started

To install dependencies:

```bash
npm install
```

To start the server:

```bash
npm start
```

To shutdown the server:

```bash
Ctrl + C
```