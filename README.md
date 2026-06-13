# StartupOS Boardroom

StartupOS is a native-feeling AI boardroom app. Six executive agents debate a startup idea, judge feasibility, roast weak assumptions, and save debates to PostgreSQL when configured.

## Run Locally

```bash
npm install
npm start
```

Open `http://localhost:4173`.

## Run As A Desktop App

```bash
npm install
npm run desktop
```

This launches an Electron window and starts the local StartupOS server behind it.

## Run With PostgreSQL In Docker

```bash
cp .env.example .env
docker compose up --build
```

Set `GROQ_API_KEY` in `.env` for live AI agents. Without a key, the app runs a built-in fallback debate and still saves locally.

## Database

PostgreSQL is the preferred database. The schema is in `backend/schema.sql`.

Tables:
- `debates`: one row per submitted startup idea.
- `debate_messages`: one row per agent line in a debate.

If `DATABASE_URL` is not set, StartupOS falls back to `data/debates.json` for local persistence.

## Groq Agents

The backend calls Groq once per agent in sequence, passing the previous boardroom messages as context so the agents can respond to each other. Each response is stored as a spoken line plus a public reasoning summary. Hidden chain-of-thought is not requested or displayed.
