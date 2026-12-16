# Pip with Flue

Use Flue for Pip. The isolated test ran Flue 2.3.1 in a Bun 1.4.5 worker beside a Bun HTTP server. The same worker passed offline on Node 26.15.0. Keep the process boundary so we can switch to [Flue's documented Node target](https://flueframework.com/docs/guide/node-target/) if Bun compatibility changes. The main Bun app now integrates Pip in `server/pip`. The standalone Vite demo still uses local chat responses.

## What passed

- Pip read a fixed synthetic week through an authenticated loopback endpoint. Drizzle queried native `bun:sqlite`. The response excluded one hidden event and one outside the week. No Google account is used by this test.
- Claude Haiku 5.5 chose the tools and produced an editable Word document and a matching one-page PDF using [Anthropic's hosted skills](https://platform.claude.com/docs/en/build-with-claude/skills-guide). Code runs in the hosted container. Pip has no shell tool on the VPS.
- Both downloads contained Schwimmen at 14:30 on Tuesday and Klavier at 16:00 on Thursday. A fresh worker read both files' metadata from the completed Flue submission in a separate SQLite database, with no second calendar read or real API key. Flue updates a named data part in place, so Pip publishes all files together.
- The live Haiku run reported 1,102 cached input tokens for the agent and 106,109 for the hosted document job across its internal steps. These counts vary by run. Pi uses short retention for the stable tool list, instructions and transcript. The document SDK uses [automatic five-minute caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) with a consistent skill order.
- PowerPoint is optional. Its initial live trial used Sonnet 4.6. The current Haiku configuration has offline coverage for slides.

## Run locally

The experiment imports the Claude provider and document generation code from
`server/pip`. Run `bun install --frozen-lockfile` at the repository root first.
Then run the offline suite from this directory with Bun and Node installed.

```sh
bun install --frozen-lockfile
bun run check
```

The test substitutes HTTP responses for Claude, including a paused turn and a resumed container. It checks serialized cache controls, file contents, unauthorized requests and reopening a completed result. Each run prints the temporary output directory and closes the HTTP server.

The commands below are billable and require `ANTHROPIC_API_KEY` in the environment. They only send synthetic calendar data.

```sh
bun run live                 # Word and PDF
PIP_SLIDES=1 bun run live    # PowerPoint
bun run check:cache          # Two requests with a shared synthetic prefix
```

Each worker handles one job. For a persistent service, scope state and file access to the signed-in household and job, define file retention locally and at Anthropic, and add idempotency before enabling retries for interrupted jobs. The test only covers recovery of completed submissions.
