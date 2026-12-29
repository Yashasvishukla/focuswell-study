# Focuswell

A private, local first Pomodoro workspace for studying. The interface uses system typography, clear controls and a responsive layout inspired by Apple design.

## Run locally

Use Node.js 20 or later.

~~~sh
npm run dev
~~~

Open http://localhost:3000. No dependencies or environment variables are required. Set \`PORT\` to use another port.

## Deploy to Vercel

1. Import the GitHub repository into Vercel.
2. Select **Other** as the framework preset if prompted.
3. Use \`npm run build\` as the build command and \`dist\` as the output directory. The included \`vercel.json\` supplies these settings.
4. Deploy. No environment variables or server services are needed.

## Features

- Start, pause, resume, reset and save a focus session early.
- Configure focus and break lengths, a daily goal and an optional completion sound.
- Record study labels and notes. Review, edit, add or delete sessions in the journal.
- Browse a calendar with focused time for each local day.
- Export and restore JSON backups from Settings. Version 1 backups from the original standalone app are supported.
- Timer state survives a page reload. A running timer completes at its scheduled time when the app is reopened.

## Data and privacy

Data is stored in the current browser's local storage. It stays on that device and browser, and is not synced between devices. Clearing site data removes it. Export a backup before changing browsers or clearing storage. A deployed site has a different storage origin from the original local HTML file, so import a backup to move existing history.

Timer time is based on elapsed wall clock time. Pause before stepping away if you do not want that time counted. Breaks do not count as focused time. Sessions spanning midnight are split across local dates.

## Development

~~~sh
npm test
npm run build
npm start
~~~

The build copies the static app into \`dist/\`. The app has no runtime dependencies, analytics or external requests.
