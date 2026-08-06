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

Expected response: a JSON array of your job applications, newest first, with linked skills and contacts.

- `POST /api/jobs`
- URL: `http://localhost:3000/api/jobs`
- Body: `{"company": "Acme Analytics", "role": "Data Analyst Intern", "status": "Applied", "date_applied": "2026-06-11"}`

Expected response: the created job as JSON. `status` is optional and must be one of `Wishlist, Applied, Interviewing, Offer, Rejected` (defaults to `Applied`).

- `GET /api/jobs/:id`
- URL: `http://localhost:3000/api/jobs/:id`

Expected response: a single job record as JSON. Returns `404` if not found.

- `PUT /api/jobs/:id`
- URL: `http://localhost:3000/api/jobs/:id`
- Body: `{"status": "Interviewing", "notes": "Screening complete"}`

Expected response: the updated job as JSON. Fields are optional, but `company` and `role` cannot be empty.

- `DELETE /api/jobs/:id`
- URL: `http://localhost:3000/api/jobs/:id`

Expected response: `204 No Content` on success, or `404` if the job does not exist.

### Contacts endpoints:
- `GET /api/contacts`
- URL: `http://localhost:3000/api/contacts`

Expected response: a JSON array of contacts, newest first.

- `POST /api/contacts`
- URL: `http://localhost:3000/api/contacts`
- Body: `{"name": "Sam Smith", "email": "SamSmith@OSU.com", "company": "OSU", "job_id": 1}`

Expected response: the created contact as JSON. `name` is required. `job_id` is optional, but if provided it must reference an existing job.

- `GET /api/contacts/:id`
- URL: `http://localhost:3000/api/contacts/:id`

Expected response: a single contact record as JSON. Returns `404` if not found.

- `PUT /api/contacts/:id`
- URL: `http://localhost:3000/api/contacts/:id`
- Body: `{"title": "Product Owner", "notes": "Follow up next week"}`

Expected response: the updated contact as JSON. Fields are optional, but `name` cannot be empty.

- `DELETE /api/contacts/:id`
- URL: `http://localhost:3000/api/contacts/:id`

Expected response: `204 No Content` on success, or `404` if the contact does not exist.

The SQLite database file (`database.sqlite`) is created automatically on first start.

### Skills endpoints:
- `GET /api/skills`
- URL: `http://localhost:3000/api/skills`

Expected response: a JSON array of your skills, each with `comfort_level` (0-100) and `demand` (how many of your jobs are linked to that skill).

- `POST /api/skills`
- URL: `http://localhost:3000/api/skills`
- Body: `{"name": "Python", "comfort_level": 85}`

Expected response: the created skill as JSON. `comfort_level` is optional (defaults to 0). Returns `409` if the skill already exists.

- `GET /api/skills/:id`
- URL: `http://localhost:3000/api/skills/:id`

Expected response: a single skill record as JSON. Returns `404` if the skill does not exist.

- `PUT /api/skills/:id`
- Body: `{"comfort_level": 90}` (both fields optional: `name`, `comfort_level`)

- `DELETE /api/skills/:id`

Deleting a skill also removes its links to jobs.

### Job-skill linking:
- `POST /api/jobs/:id/skills`
- Body: `{"name": "Python"}`

Links the skill to the job, creating the skill first if it does not exist yet. Linked skills appear in the `skills` field of `GET /api/jobs`.

- `DELETE /api/jobs/:jobId/skills/:skillId`

Removes the link between the job and the skill (the skill itself is kept).

- `PUT /api/jobs/:jobId/skills`
- Body: `{"skill_ids": [1, 2, 3]}`

Replace the current job-skill relationships with the provided skill list.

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