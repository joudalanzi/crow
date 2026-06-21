# Crow (غراب) — Frontend

Public frontend for **Crow**, an event booking and management platform for conferences and exhibitions.

The Laravel API backend is maintained separately as a private repository.

## Features

- Public website: hero, about, services, blog, and contact
- Event booking flow and RSVP invitations
- Admin dashboard (bookings, employees, roles, crowds, surveys, attendance)
- SEO management (meta tags, sitemap, structured content panels)
- Arabic-first UI with responsive layout

## Tech Stack

- [React 18](https://react.dev/) + [Vite 5](https://vitejs.dev/)
- [React Router](https://reactrouter.com/)
- [react-helmet-async](https://github.com/staylor/react-helmet-async) for SEO

## Prerequisites

- Node.js 18+
- A running Crow Laravel API (private backend) for full functionality

## Setup

```bash
git clone https://github.com/joudalanzi/crow.git
cd crow
npm install
cp .env.example .env
npm run dev
```

The dev server runs at `http://localhost:5173` and proxies `/api`, `/storage`, `/sitemap.xml`, and `/robots.txt` to the backend (default `http://127.0.0.1:8001`).

## Environment Variables

Copy `.env.example` to `.env` for local development:

| Variable | Description |
|----------|-------------|
| `VITE_DEV_API_ORIGIN` | Backend URL for the Vite dev proxy (e.g. `http://127.0.0.1:8001`) |

For production builds, create `.env.production`:

| Variable | Description |
|----------|-------------|
| `VITE_API_BASE_URL` | Full API URL (e.g. `https://api.example.com/api`) |
| `VITE_FRONTEND_URL` | Public site URL for SEO injection in `index.html` |
| `VITE_STORAGE_BASE_URL` | Optional custom storage/CDN base URL |

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Production build (includes SEO and sitemap steps) |
| `npm run preview` | Preview production build locally |
| `npm run test` | Run Jest tests |

## Project Structure

```
src/
  components/   # UI components and admin content panels
  pages/        # Routes (home, blog, admin, RSVP, attendance, …)
  context/      # App data and auth state
  constants/    # Content defaults and SEO page config
  utils/        # API client and helpers
plugins/        # Vite SEO inject plugin
scripts/        # Post-build SEO and sitemap scripts
```

## Backend

This repository contains the frontend only. The API (Laravel, JWT, database, file storage) is not included here.

Configure `VITE_DEV_API_ORIGIN` or `VITE_API_BASE_URL` to point to your backend instance.

## License

MIT — see [LICENSE](LICENSE).
