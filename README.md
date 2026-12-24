# Christmas Card 2026

A simple Christmas e-card: "Merry Christmas and Happy New Year from Clara, Xander and Iris!"

- `/` — the card with the photo gallery and a reply form (name, message, optional emoji)
- `/admin` — password-protected page to upload and delete photos and to read replies

Photos and replies are both stored in Postgres.

## Run locally

```bash
npm install
ADMIN_PASSWORD=changeme DATABASE_URL=postgresql://postgres:postgres@localhost:5432/christmas_card npm start
```

Open http://localhost:3000 and http://localhost:3000/admin (user name is `admin` unless you set `ADMIN_USER`).

## Environment variables

| Name | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Postgres connection string. Railway sets this when you add a Postgres database to the project. |
| `ADMIN_PASSWORD` | Yes | Password for `/admin` and `/api/admin`. Login uses HTTP Basic auth. Leave unset to turn the admin area off. |
| `ADMIN_USER` | No | Admin user name. Default `admin`. |
| `PORT` | No | Port to listen on. Railway sets this for you. |

## Limits

- Photos: JPEG, PNG, GIF, WebP or AVIF. Up to 8 MB each, up to 12 at a time.
- Replies: name up to 60 characters, message up to 500 characters, one of the offered emoji or none.
- Rate limit: 10 replies per 10 minutes per IP address (kept in memory).

## Deploy on Railway

1. Push this repo to GitHub and create a new Railway project from it.
2. Add a **Postgres** database to the project (New → Database → PostgreSQL). The web service gets `DATABASE_URL` automatically. If not, add a reference to `${{Postgres.DATABASE_URL}}`.
3. Set `ADMIN_PASSWORD` (and `ADMIN_USER` if you want another user name).
4. Deploy. The app creates the `replies` and `photos` tables on start.
