<p align="center"><img src="docs/sahisewaq-logo.svg" width="420" alt="SahiSewaQ"/></p>

<p align="center"><b>Right service. Zero waiting.</b></p>

# SahiSewaQ: Digital Queue Management System

Citizens book a token online, watch the queue live and get notified when their turn is near, instead of standing in line at government offices. Staff run their counters from a dashboard, and admins manage services, counters and reports.

**Live demo:** https://sahisewaq.vercel.app  
**API health:** https://sahisewaq-api.onrender.com/api/health

> The backend runs on a free Render plan that sleeps when idle. The **first request can take 30 to 60 seconds**; after that it is fast.

## Demo video
(Add your video here: drag the file into this README on GitHub, or paste a YouTube link.)

## Screenshots
| Home | Book a token | Your token |
|---|---|---|
| ![Home](docs/screenshots/home.png) | ![Book](docs/screenshots/book.png) | ![Token](docs/screenshots/token.png) |

| Live tracking | Staff dashboard | Admin monitor |
|---|---|---|
| ![Track](docs/screenshots/track.png) | ![Staff](docs/screenshots/staff.png) | ![Monitor](docs/screenshots/admin-monitor.png) |

![Reports](docs/screenshots/admin-reports.png)

## Try it
| Role | Email | Password |
|---|---|---|
| Citizen | no login needed | |
| Staff (Counter 1) | ravi@sahisewaq.com | Staff@123 |
The admin dashboard is private. The screenshots above show it, and I'm happy to give a live walkthrough.

These are demo accounts on a demo database with sample data. Please do not enter real personal information.

**Quick tour:** book a token on `/book`, open `/track` on your phone, then log in as staff, open the counter and press **Call next token**. The citizen screen updates instantly.

## Features
**Citizens**
- Book a token for any service (today or up to 7 days ahead), with no account
- Live queue position, counter number and estimated wait, with no page refresh
- QR code on the token to reopen live status on a phone
- Cancel or reschedule a token
- SMS and email notifications: booking confirmed, turn near, your turn, delays

**Staff**
- Open, pause, resume and close their counter
- Call next, complete or skip a token
- Live waiting queue with priority tokens highlighted

**Admin**
- Live monitor of every counter and service
- Manage offices, services (hours, daily limits), counters and staff
- Priority tokens for senior citizens, people with disabilities and emergencies
- Reports: average waiting time, tokens per counter, peak hours, completion rate, CSV export

## How it works
- **Conflict-free token numbers:** a per-service, per-day counter is incremented in one atomic MongoDB operation that also checks the daily limit, so two people can never get the same number.
- **Queue order:** priority tokens first, then first come, first served.
- **Wait-time estimate:** `people ahead × average service time ÷ open counters`. The average comes from the last 20 completed tokens, and falls back to the admin's estimate until there is enough data.
- **Real time:** Socket.io rooms per service and date. The server only announces that a queue changed, and the client refetches its own data, so no personal details travel over sockets.
- **Security:** JWT login with role-based access (admin, staff), hashed passwords, helmet headers, rate limiting, input validation, and citizens must match their mobile number to view, cancel or reschedule a token.

```mermaid
flowchart LR
  A[Citizen] -->|book / track| B[React app on Vercel]
  S[Staff] --> B
  M[Admin] --> B
  B -->|REST + Socket.io| C[Express API on Render]
  C --> D[(MongoDB Atlas)]
  C --> E[Email / SMS]
```

## Tech stack
React (Vite), Tailwind CSS, React Router, Recharts, Node.js, Express, MongoDB with Mongoose, Socket.io, JWT, Nodemailer, deployed on Vercel and Render.

## Honest notes
- **SMS is simulated** (messages are logged and shown in the admin notification log). The Twilio integration is wired in and activates when credentials are set.
- **Email is real locally** (SMTP, or a test inbox with preview links) but **simulated on the live demo**, because free Render plans block outbound SMTP ports.
- **Report history on the live demo is generated sample data** (`server/seed-demo.js`).

## Run locally
Requirements: Node.js 18+ and a MongoDB Atlas (free) database.

```bash
git clone https://github.com/riya-aggarwal31072003/sahisewaq.git
cd sahisewaq

# Backend
cd server
cp .env.example .env      # then fill in MONGO_URI and JWT_SECRET
npm install
npm run seed              # creates the first admin
npm run dev

# Frontend (new terminal)
cd client
cp .env.example .env
npm install
npm run dev
```
Open http://localhost:5173. Optional sample data for reports: `npm run seed:demo` in `server`.

### Environment variables (server)
| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | secret used to sign login tokens |
| `CLIENT_URL` | allowed frontend origin(s), comma separated |
| `EMAIL_MODE` | set to `off` to simulate email |
| `SMTP_*`, `MAIL_FROM` | optional real email delivery |
| `TWILIO_*` | optional real SMS delivery |

## Tests
With the backend running: `npm run smoke` in `server` runs 34 end-to-end checks (booking rules, daily limits, priority order, staff operations, access control) and fails if any call takes longer than 2 seconds.

## API overview
| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/register` (admin) |
| Public | `GET /api/offices`, `GET /api/services`, `POST /api/tokens`, `GET /api/tokens/lookup`, `PUT /api/tokens/:id/cancel`, `PUT /api/tokens/:id/reschedule` |
| Queue | `GET /api/queue/status`, `GET /api/queue/service/:id` |
| Staff | `GET /api/staff/counter`, `PUT /api/staff/counter/status`, `POST /api/staff/counter/call-next`, `PUT /api/staff/tokens/:id/complete`, `PUT /api/staff/tokens/:id/skip` |
| Admin | `/api/offices`, `/api/services`, `/api/counters` (CRUD), `GET /api/admin/monitor`, `GET /api/admin/reports`, `PUT /api/tokens/:id/priority` |

## Project structure
```
sahisewaq/
├── client/    React app (pages, components, hooks, api)
├── server/    Express API (models, controllers, routes, utils, socket, scripts)
└── docs/      logo, screenshots, user flow, database design
```

## Scope and future work
Out of scope for this version: payments, biometric verification, legacy database integration, offline mode, a native mobile app and cross-office queue sync.
Planned: mobile app, AI-based wait-time prediction, multi-language support, real SMS provider, and e-governance portal integration.

## About
Built as a full-stack project in 15 days.
