# Calepin Notes

*[Version française](README.fr.md)*

An offline-first Markdown notes app for computers and phones, with an MCP server for AI agents. Working name, not legally cleared.

Specification: [`SPEC.md`](SPEC.md). Visual identity: [`docs/brand-brief.md`](docs/brand-brief.md). Guidelines for AI assistants: [`docs/ai-guidelines.md`](docs/ai-guidelines.md). These three documents are in French.

## Requirements

- Node.js 24 or later, pnpm 12 (`corepack enable`)
- Docker (PostgreSQL 18 and Mailpit)

Versions chosen in phase 1: AdonisJS 7.7, Lucid 22, VineJS 4, Japa 5, Vue 3.5, Vue Router 5, Pinia 4, vue-i18n 11, Vite 8, Tailwind CSS 4.3, Vitest 5, Playwright 1.65, TypeScript 6. Phase 2: Dexie 4.4, uuid 14 (v7), fake-indexeddb 6 (tests).

## Local setup

```bash
pnpm dev:setup   # once (or after a change of dependencies or migrations)
pnpm dev
```

`pnpm dev:setup` checks Node and Docker, installs the dependencies, starts PostgreSQL and Mailpit, creates `server/.env` with its key, then applies the migrations. It is safe to run again: an existing `server/.env` is never overwritten. `pnpm dev:setup --seed` also creates the demo accounts (`alice@example.test`, `bob@example.test`); run it only once, on an empty database.

The same by hand:

```bash
pnpm install
docker compose -f docker/docker-compose.yml up -d postgres mailpit
cp server/.env.example server/.env && pnpm --filter server exec node ace generate:key
pnpm --filter server exec node ace migration:run
pnpm dev
```

- App: http://localhost:5173
- API: http://localhost:3333/api
- Development e-mails (Mailpit): http://localhost:8025

To run everything in Docker: `docker compose -f docker/docker-compose.yml up --build`.

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test   # Japa (PostgreSQL), Vitest
pnpm test:e2e                             # Playwright
```

`pnpm test:e2e` runs four Playwright projects, all on production builds: `chromium` (the web app, `vite build` then `vite preview` on port 4173, `/api` proxied to AdonisJS), `pwa` (the same build with its service worker, for the offline journeys such as `web/e2e/offline.spec.ts`), `desktop` (the desktop app's build of the SPA, port 4174) and `site` (the marketing site, port 4321).

## Offline (PWA)

- **Installing**: from Chrome or Edge, the "Install" button of the address bar; on Android, "Add to Home screen"; on iOS (Safari), "Share" then "Add to Home Screen". The service worker only exists in the production build (`pnpm build`), not with `pnpm dev`.
- **What works without a network**: the app starts from the service worker's cache (HTML, JS, CSS, fonts, Shiki grammars, Mermaid, KaTeX); Mermaid's ELK layout, 1.5 MB that only the diagrams with `layout: elk` need, is kept from its first use online; the notes come from the device's local database. You can create, edit, organize, preview and export your notes; changes wait in the local queue and leave with the sync once the network is back. The revision history needs a connection.
- **Updates**: a new version is never applied while you are typing; a banner, "A new version is available.", offers to reload.
- **Colors**: the manifest has no standard field for dark mode; it carries the light pair (splash screen, title bar at installation). The dark pair is applied by the `<meta name="theme-color" media="(prefers-color-scheme: dark)">` tag of `index.html`.
- **Persistent storage**: requested at first launch; the result, the space used and the "Export all notes" button are in **Settings › Notes**, section "Storage and offline".
- **Testing**: `pnpm test:e2e` (project `pwa`) cuts the network, reloads the app, creates and edits a note, checks the rendering of code, formulas and diagrams, then the sync once the network is back.

## Desktop app (macOS; Windows and Linux in beta)

The same app in a native window (Tauri 2), installed from a `.dmg` disk image (macOS), a `-setup.exe` (Windows), an `.AppImage` or a `.deb` (Linux). It opens without a network; the notes stay on the computer and sync with the server the app was built for.

```bash
pnpm desktop:dev                                            # development window, local server (pnpm dev alongside)
pnpm desktop:build                                          # .dmg for the app's domain (brand.appDomain)
VITE_SERVER_URL=http://localhost:3333 pnpm desktop:build    # .dmg for another server
pnpm mobile:ios run                                         # iPhone app prototype, on a Mac (docs/ios-app.md)
```

Requirements on the Mac: the Xcode Command Line Tools (`xcode-select --install`) and Rust (rustup). The `.dmg` is written to `desktop/src-tauri/target/release/bundle/dmg/`. A release (`pnpm release`, see [`docs/release.md`](docs/release.md)) builds the installers of the three systems and publishes them.

**First launch of a downloaded `.dmg`**: the app is not signed with an Apple Developer account yet, so macOS blocks it once. Open the app, dismiss the warning, then go to **System Settings › Privacy & Security** and click **"Open Anyway"**. If macOS says the app is damaged: `xattr -dr com.apple.quarantine "/Applications/Calepin Notes.app"`.

**Updates**: the installed app updates itself when you quit it (the `.deb` package shows a notice with a download link instead), once the signing key is in place ([`docs/release.md`](docs/release.md#signing-key-of-the-updates)). A local build never updates itself.

Details and inner workings: [`desktop/README.md`](desktop/README.md).

## Marketing site

`site/` is a static Astro site, in English (`/`) and French (`/fr/`), with a page about AI agents (`/agents/`, `/fr/agents/`): download buttons (always the installers of the latest release, under the fixed names of `brand.desktopDownloads`) and a link to the web version. The domains, the product name and the colors come from `shared/src/brand.ts`: the site is on `brand.domain`, the app on `brand.appDomain`.

The "Themes" section recolors the whole page with the app's themes, light or dark, without a script: radio buttons read by the stylesheet (`:has(…:checked)`), generated from `brand.ts` by `site/build/brand_theme.ts`. The site always opens on the light Calepin theme, and the choice is not kept from one page to the next.

The page about agents has the only script of the site: the "Copy" buttons of the code blocks (`site/src/scripts/copy_code.ts`), served as a file of the site. The Content-Security-Policy allows nothing else (`script-src 'self'`), and `site/scripts/check_dist.mjs` fails the build on an inline or external script.

```bash
pnpm --filter site dev       # http://localhost:4321
pnpm --filter site build     # site/dist
```

In production, the site is built into the Docker image and served by Caddy on `SITE_DOMAIN` (see [`docs/deploy.md`](docs/deploy.md)).

## Import

**Settings › Notes**, section "Import", reads `.md` and `.html` files, a whole folder or a `.zip` archive (an "Export everything", for example): sub-folders become nested notebooks, the YAML front matter of our exports is read back (tags, status, dates), HTML is converted to Markdown. Everything happens on the device, even offline. Images stored with the notes (same folder or same archive) and embedded images (`data:`) become attachments; an image that is missing or refused leaves a marker in the note and can be attached later ("Re-attach images"). Importing again always creates new notes. Instructions and limits: [`docs/import.md`](docs/import.md) (in French).

**Unused images**: an image that no note, revision or template mentions for 30 days is deleted, then its file 30 days later (`PurgeUnusedAttachments` job, every night at 4:00, or `node ace attachments:purge-unused`).

## Coming from Apple Notes

`scripts/export-apple-notes.js` exports the notes of the Notes app (macOS) as folders of HTML files, to import into the app afterwards. Instructions and limits: [`docs/export-apple-notes.md`](docs/export-apple-notes.md) (in French).

## AI agents (MCP server)

The MCP server (SPEC §10) answers on `POST /mcp` (Streamable HTTP, stateless), authenticated by an `Authorization: Bearer` token.

1. In **Settings › AI and agents**, create a token (name of the agent, "Read and write" or "Read only" access). The token is shown only once.
2. Copy the command offered, for example:

```bash
claude mcp add --transport http calepin-notes https://notes.example.com/mcp --header "Authorization: Bearer cpn_…"
```

   For Codex, choose "Codex": its CLI reads the token from an environment variable (`--bearer-token-env-var`), never from the command. Add the `export` line to your shell profile (for example `~/.zshrc`), so that Codex finds the token in a new terminal:

```bash
export CALEPIN_NOTES_MCP_TOKEN="cpn_…"
codex mcp add calepin-notes --url https://notes.example.com/mcp --bearer-token-env-var CALEPIN_NOTES_MCP_TOKEN
```

   For another agent, choose "Other agents": the dialog gives a JSON configuration to add to the agent's MCP configuration file (the file and its exact format depend on the agent):

```json
{
  "mcpServers": {
    "calepin-notes": {
      "type": "http",
      "url": "https://notes.example.com/mcp",
      "headers": { "Authorization": "Bearer cpn_…" }
    }
  }
}
```

Locally, the address is `http://localhost:3333/mcp`. A token is revoked from the same settings; it stops working at once.

- **Tools**: `search_notes`, `read_note`, `list_notebooks`, `list_tags`, `list_templates`, `list_attachments`, `read_attachment` (every token); `create_note` (with an optional `template`), `update_note` (refused when `base_revision` is out of date, the current version is returned), `append_to_note`, `set_status`, `trash_note`, `create_notebook`, `rename_notebook`, `create_tag`, `add_attachment` ("Read and write" tokens only). Attachments are images (png, jpeg, webp, gif, 1 MB at most and 50 MB per account; 10 MB and 2 GB on the Pro plan): `read_attachment` returns the image as a base64 image block (over 3.5 MB, its metadata only), `add_attachment(note_id, filename, data)` takes the bytes in base64 (up to the largest file of the plan) and does not change the note (neither revision nor `sync_seq`); adding the same image to a note twice returns the existing attachment (`created: false`). No tool deletes for good: `trash_note` moves to the trash.
- **Dates in templates**: written in the account's time zone, read automatically from the browser.
- **Limits**: 120 requests per minute and per account, 600 per IP address; 30 token creations per hour.
- **Activity**: each call is logged for 30 days (`agent_activity`), visible in the sidebar; a note being read or written blinks, a written note carries the "Written by an agent" mark until it is opened. Purged every night by the worker (`server/start/scheduler.ts`), or by hand with `node ace agents:purge-activity`.
- **Real time**: open apps receive an SSE signal (`/__transmit`, AdonisJS Transmit) and pull the sync at once; without that signal, the periodic pull every 30 s takes over. With several server instances, `TRANSMIT_TRANSPORT=postgres` relays these signals between them through PostgreSQL (`LISTEN`/`NOTIFY`), with no other service.

### Planning with an agent

The first-launch assistant (reopened from the **Help** page) connects an agent, then suggests a way of working together: the agent writes a plan in a note from the "Implementation plan" template, you review and annotate it, then the agent works from the note. Guide, also shown in the app (Help page): [`docs/plan-with-your-agent.md`](docs/plan-with-your-agent.md) (French: [`docs/plan-with-your-agent.fr.md`](docs/plan-with-your-agent.fr.md)).

### One notebook per project, shared by all your agents

So that the plans, decisions and research of a project do not stay in `ai-plan.md` files of a repository: one notebook per project, one tag per kind of note. **Settings › AI and agents**, section "Project context for your agents", gives the rule to paste into the repository's `CLAUDE.md` or `AGENTS.md`, in English or French, with the notebook's id; the template gallery has an "AI agents" theme (project context, research notes, session handoff). Guide, also shown on the Help page: [`docs/agent-context.md`](docs/agent-context.md) (French: [`docs/agent-context.fr.md`](docs/agent-context.fr.md)).

## Two-factor authentication

An account can add a TOTP code (authenticator app) to its password, from the settings. Signing in then takes two steps: `POST /api/auth/login` answers 202 without opening a session, then `POST /api/auth/two-factor` expects the code (or a single-use recovery code) within 10 minutes.

- **Storage**: the secret is encrypted with `APP_KEY` and tied to the account; recovery codes are hashed. Changing `APP_KEY` makes the secrets unreadable: recovery codes and the command below are then the only ways in.
- **Limits**: at sign-in, 5 wrong codes from one IP address block that address on the account for 20 minutes, and 10 from all addresses together block sign-in to the account; in the settings, 5 wrong codes or passwords block for 20 minutes; 10 code submissions per minute and per IP address. An accepted TOTP code is never accepted twice.
- **Locked-out user** (app and recovery codes lost): after checking their identity, `node ace two-factor:disable <email>` turns off two-factor authentication for the account, which is then protected by its password only.
- MCP tokens are not affected.

## Account deletion

From **Settings › Account**, section "Delete account", with the password (and a code if two-factor authentication is on). The account is marked as deleted (`users.deleted_at`): all its sessions and MCP tokens stop working, a confirmation e-mail gives the erasure date, and the address stays reserved.

- **Grace period**: 30 days. Signing in with the right password (and the right code) does not open a session but offers "Cancel deletion".
- **Purge**: `node ace accounts:purge-deleted` erases the accounts deleted more than 30 days ago, with all their rows (cascade) and their attachments on disk. In production, the worker runs it every night (`PurgeDeletedAccounts` job, 3:45, Paris time); the command remains available and is safe to run again.

## Production server

Guide of the official service's server (VPS with Docker, HTTPS, e-mails and backups), for its operator only: installing the app on another server is not allowed (see [License](#license)): [`docs/deploy.md`](docs/deploy.md) (French: [`docs/deploy.fr.md`](docs/deploy.fr.md)). Releasing a version (image, deployment, installers) with one tag: [`docs/release.md`](docs/release.md).

## Backups

In production, every night at 2:30 (Paris time), before the purges, the worker backs up the database (`pg_dump`) and the attachments into the `backups` volume, one directory per backup. It keeps the latest backup of each of the last 7 days and the latest of each of the last 4 Sundays. The job queues (`queue_jobs`, `queue_schedules`) are backed up empty: after a restore, the purges do not catch up on the nights since the backup.

- **Off the server**: with `BACKUP_RCLONE_REMOTE` and an rclone remote defined by `RCLONE_CONFIG_<NAME>_*` variables, each backup is also copied off the server, for example to an S3 bucket encrypted by a `crypt` remote (example in `docker/.env.prod.example`). Backups removed by the rotation are deleted there by name; the remote copy is never a mirror.
- **By hand**: in the worker, the only service that mounts the `backups` volume (run in `app`, the backup would be lost at the next restart): `docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod exec worker node ace backup:run` (before an update), and likewise `backup:list`.
- **Restoring**: it replaces the whole database and all the attachments. Nothing is erased until both archives have been read in full; the database is then replaced in a single transaction, schema included: after going back to a backup older than an update, the migrations of the installed version are applied again at restart. Add `--from-remote` for a backup that only exists off the server.
- **Personal data**: a purged account stays in the backups until they rotate, about 5 weeks at most, off the server included. The privacy policy of the service mentions it.

```bash
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod stop app worker
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod run --rm worker node ace backup:restore <name> --force
docker compose -f docker/docker-compose.prod.yml --env-file docker/.env.prod up -d
```

## Environment variables

See `server/.env.example`. Notable ones: `APP_URL` (links in e-mails), `REGISTRATION_OPEN` (close public sign-up), `MAIL_MAILER` (`smtp`: Mailpit locally, Resend's SMTP relay in production; `resend` to go through Resend's API with `RESEND_API_KEY`). `STRIPE_*` (payment of the Pro plan, nothing sold without them: [`server/app/billing/README.md`](server/app/billing/README.md)). Production: `docker/.env.prod.example`.

## Known limits

- iOS may purge the storage of a PWA left unused for several weeks; only changes not synced yet would then be lost. The state of persistent storage is shown in **Settings › Notes**, section "Storage and offline", where you can also export all your notes to be safe.

## License

All rights reserved: see [`LICENSE`](LICENSE). The code is public to be read, not to be reused, and self-hosting is not allowed. Only the files of [`examples/plugins/`](examples/plugins/) may be copied, to write plugins for the app.
