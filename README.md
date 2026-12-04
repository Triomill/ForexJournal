# Forex Trading Journal

A full-stack PERN (PostgreSQL, Express.js, React, Node.js + Vite) Forex Trading Journal designed for web and future mobile (React Native) clients.

## Project Documentation
- [Product Vision & Discovery](docs/SRC.md)
- [Software Requirements Specification (SRS)](docs/ARCHITECTURE.md)

## Structure
- `backend/` — Node.js + Express REST API (`/api` and `/api/v1`) and PostgreSQL migrations
- `frontend/` — React + Vite web application
- `docs/` — Project specifications and architecture docs

## Quick Start (Development)
1. Provision a PostgreSQL database (cloud-hosted such as Neon/Supabase/Render, or use the embedded PGlite mode configured in `backend/.env`).
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` (and `DB_SSL=true` for cloud PostgreSQL) plus `JWT_SECRET` (at least 32 characters).
3. In `backend/`: `npm install` then `npm run dev`
4. In `frontend/`: `npm install` then `npm run dev`

## Authentication Provider Configuration (`backend/.env`)

### Google Sign-In & Registration (OAuth 2.0)
1. In Google Cloud Console, create an OAuth 2.0 Web Client.
2. Add your Authorized Redirect URI:
   - Local development (via Vite proxy): `http://localhost:5173/api/auth/google/callback`
   - Production: `https://your-domain.com/api/auth/google/callback`
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and optionally `GOOGLE_REDIRECT_URI` in `backend/.env`. Never expose `GOOGLE_CLIENT_SECRET` in frontend code.

### Outbound Email Delivery (Email Verification & Password Recovery)
Configure **either** an SMTP server or the Resend API in `backend/.env` along with `EMAIL_FROM`:
- **Option A — SMTP:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`true` for port 465), `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- **Option B — Resend:** `RESEND_API_KEY`, `EMAIL_FROM`

If no email provider is configured, the server reports email delivery as unconfigured rather than pretending messages were sent.
