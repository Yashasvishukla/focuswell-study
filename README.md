# Focuswell

A Pomodoro workspace with a study planner, journal and calendar. Study items move through New, In progress and Done. Each parent can contain subtasks. Start a focus timer from a parent card.

## Run locally

Use Node.js 22 or later.

```sh
npm run dev
```

Open http://localhost:3000 and sign in with `focuswell-local`. Local data is saved in `.data/focuswell.sqlite`. Set `WORKSPACE_PASSWORD` and `SESSION_SECRET` to override the development defaults.

## Deploy to Vercel

1. Create a Turso database and a database token with write access.
2. Import this repository into Vercel with the Other preset.
3. Set these environment variables in the Vercel project.

| Variable | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Database URL beginning with `libsql://` or `https://` |
| `TURSO_AUTH_TOKEN` | Turso database token |
| `WORKSPACE_PASSWORD` | A strong, unique workspace password |
| `SESSION_SECRET` | A random secret of at least 32 characters |

4. Deploy. The included configuration builds `dist` and Vercel serves the API functions from `api/`.

Generate a secret with `openssl rand -hex 32`. Use separate databases for preview and production deployments.

Vercel functions have an ephemeral filesystem, so production uses Turso's SQLite compatible database over HTTPS. See [Vercel filesystem support](https://vercel.com/docs/functions/runtimes) and the [libSQL HTTP protocol](https://github.com/tursodatabase/libsql/blob/main/docs/HTTP_V2_SPEC.md).

## Storage and access

The workspace uses one password for all devices. Sessions, notes, settings, timer state and planner items are stored in SQLite. Changes are saved automatically. Concurrent edits use a revision check and prompt before replacing another tab's changes.

Use Settings to export or import a backup. For data from the previous browser version, use Import old browser data when available on the same origin, or export from the old app and import the JSON here. Import replaces the current workspace.

The app is intended for one private workspace. Keep the password and database token private. The hosted database must be provisioned before the app can save data.

## Development

```sh
npm run build
npm start
```

The timer uses wall clock time and completes at its scheduled end when the app is reopened. Pause it before stepping away to exclude that time.
