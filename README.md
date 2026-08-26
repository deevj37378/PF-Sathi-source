# PF Sathi

An independent, bilingual prototype that makes a PF transfer after a job change easier to understand and complete. It uses synthetic data only and is not affiliated with EPFO or the Government of India.

## Run locally

```bash
docker compose up --build
```

Open `http://localhost:3000`. This starts the Node backend and PostgreSQL database together. Demo accounts:

| Scenario | UAN | Password |
| --- | --- | --- |
| Ready to transfer | `100200300400` | `PFSathi2026` |
| Missing exit date | `100200300401` | `PFSathi2026` |

You can also select **Create a demo account**. New accounts require a fictional 12-digit demo UAN beginning with `9` and an email ending in `@example.test`. Passwords are salted and hashed before PostgreSQL storage; they are never stored as plain text.

## Deploy

The service listens on `PORT`, includes a `Dockerfile`, PostgreSQL schema and `docker-compose.yml`. Deploy it to any Node/Docker host with a managed PostgreSQL database by setting `DATABASE_URL` and (when needed) `DATABASE_SSL=true`. `render.yaml` is included for a Render deployment.

## Prototype disclosure

All personal data, accounts, balances, OTP verification, claim processing, notifications and employer actions are simulated. Registration accepts only clearly marked fictional demo data and never real identifiers. The app must not be connected to a live government system.
