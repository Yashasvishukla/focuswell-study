# Focuswell

Focuswell combines a Pomodoro timer, daily study board, calendar, habit tracker, and journal with analytics. Each account has its own workspace and subtasks.

## Run locally

Use Node.js 22 or later.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 and create an account. Local data is stored in `.data/focuswell.sqlite`. Set `SESSION_SECRET` to override the development signing secret.

## Deploy to Vercel

1. Create a Turso database and a token with write access.
2. Import this repository into Vercel with the Other preset.
3. Set the following environment variables.

| Variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Database URL beginning with `libsql://` or `https://` |
| `TURSO_AUTH_TOKEN` | Turso database token |
| `SESSION_SECRET` | A random secret of at least 32 characters |

Generate a secret with `openssl rand -hex 32`. Use separate databases for preview and production. Deploy with the included Vercel configuration.

Vercel functions have an ephemeral filesystem, so production uses Turso's SQLite compatible database over HTTPS. See [Vercel filesystem support](https://vercel.com/docs/functions/runtimes) and the [libSQL HTTP protocol](https://github.com/tursodatabase/libsql/blob/main/docs/HTTP_V2_SPEC.md).

## Accounts and data

Create an account with an email address and a password of 12 to 128 characters. Passwords are salted and hashed. Sessions use signed, HTTP only cookies. Each account has a separate workspace. Login attempts are limited per IP address.

Email verification and password recovery by email require a mail service and are not included. Keep your password safe and export backups from Settings.

For an existing shared workspace, create a new account and use **Settings → Import shared workspace** with the previous `WORKSPACE_PASSWORD`. This variable is only needed for that import. The shared data can be claimed once into an unused account. You can also import a JSON backup from Settings.

Changes save automatically. Concurrent edits use revision checks and prompt before replacing another tab's changes. The timer uses wall clock time and completes at its scheduled end when the app is reopened.

Study items have an optional study date and support Markdown notes with a preview. The journal analytics summarize saved focus sessions, board activity, and habit checks over 7, 30, or 90 days. Board completion history reflects recorded activity. Focus notes appear on board items when the session label matches a unique item title.

## Development

```sh
npm run build
npm start
```
