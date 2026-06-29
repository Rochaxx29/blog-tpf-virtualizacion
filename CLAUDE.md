# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Personal blog built as a final project (TPF) for a virtualization/infrastructure course. The point of the repo is as much the *deployment topology* across Proxmox LXC containers as the application itself. Two containers: a **Blog CT** (Go + Caddy + static React build) and a **DB CT** (MariaDB). The app is intentionally tiny; the interesting constraints come from the runtime environment (128 MB RAM containers, no Node.js on the server, Caddy serving prebuilt assets).

Documentation/comments are in Spanish (no accents in most files). Match that when editing.

## Build & deploy

Everything is driven from PowerShell on the **dev machine** via `build.ps1` (run from repo root):

```powershell
.\build.ps1                                  # build only (frontend + Go binary)
.\build.ps1 -Deploy                          # build + deploy to lab Blog CT (192.168.100.200)
.\build.ps1 -Deploy -Env nap -BlogIP <ip>    # build + deploy to NAP Debian CT (must pass -BlogIP)
```

The script: builds the React frontend with Vite → cross-compiles Go (`GOOS=linux GOARCH=amd64 CGO_ENABLED=0`, stripped) → over SSH stops the `blog` service, uploads the binary as `blog.new` then atomically moves it into place, uploads `templates/` and `static/`, restarts the service. It does **not** copy infra config (Caddyfile, service unit, env file) — those are copied manually only when changed; the script prints the exact `scp`/`ssh` commands at the end.

Go module commands run inside `blog/`:

```powershell
cd blog
go build -o blog main.go      # local build; GOCACHE defaults to repo-local .gocache
go vet ./...
```

Frontend commands run inside `blog/frontend/`:

```powershell
cd blog\frontend
npm install
npm run build        # outputs to ../static/app (index.js, index.css, fonts/)
npm run dev          # Vite dev server, but note the app expects the Go JSON API
```

There is **no test suite** and no linter configured beyond `go vet`.

## Architecture

Request flow on the Blog CT: **Caddy (`:80`)** serves `/static/*` directly from `/var/www/blog/static` and reverse-proxies everything else to the **Go server on `127.0.0.1:8000`**. The Go server never binds a public port.

- **`blog/main.go`** — single-file Go server. Serves `templates/index.html` (which mounts the React bundle from `/static/app/`) and a JSON API. Routes use Go 1.22 method-prefixed `ServeMux` patterns (`GET /{$}`, `DELETE /api/entradas/{id}`, etc.). Talks to MariaDB over the network (DB lives on a separate container). All config comes from env vars with hardcoded lab fallbacks: `DB_DSN`, `LISTEN_ADDR`, `ADMIN_USER`, `ADMIN_PASSWORD`.
- **Auth** — single admin user. Login compares credentials with `crypto/subtle` constant-time compare, then stores an opaque session token in an **in-process `map`** (`sessions`), set as the `tpf_session` HttpOnly cookie. Sessions do not survive a restart and are not shared across instances (fine for one 128 MB container). `requireAuth` wraps the mutating handlers (`/nueva-entrada`, `/cambiar-foto`, `DELETE /api/entradas/{id}`).
- **`blog/frontend/`** — Vite + React 18 + Tailwind, with local shadcn-style components in `src/components/ui/`. Build config is deliberate (see `vite.config.js` comments): `base: "/static/app/"` so font `url()`s resolve, `input: src/main.jsx` (no HTML emitted — Go owns the HTML), fonts self-hosted under `static/app/fonts/`. The container runs no Node.js; only the prebuilt bundle ships.
- **`infra/`** — deployment artifacts, **duplicated per environment**:
  - `schema.sql` / `grant-nap.sql` — MariaDB schema + `bloguser` grants. `datos_personales` is pinned to `id=1` and upserted so re-running is idempotent.
  - Lab (Alpine): `Caddyfile`, `openrc-blog` (OpenRC service), `mariadb-tpf-tuning.cnf`.
  - NAP (Debian): `Caddyfile.nap`, `blog.service.nap` (systemd), `blog.env.nap`, `mariadb-tpf-tuning.nap.cnf`.

`build.ps1`'s `$EnvConfigs` hashtable is the source of truth for which infra file maps to which destination in each environment.

## Two deployment environments

The same Go binary and frontend deploy to both; only infra/service management differs.

| | **lab** | **nap** |
|---|---|---|
| OS | Alpine | Debian 12 |
| Init | OpenRC (`rc-service`, `rc-update`) | systemd (`systemctl`) |
| Blog IP | `192.168.100.200` | `172.16.90.221` (pass via `-BlogIP`) |
| Service file | `infra/openrc-blog` | `infra/blog.service.nap` (+ `blog.env.nap`) |

Full step-by-step deployment logs and troubleshooting live in `DEPLOY_PROXMOX_LXC.md` (lab) and `DEPLOY_NAP_DEBIAN.md` (NAP). `INFORME.md`/`INFORME.pdf` are the submitted report.

## Editing gotchas

- **Credentials are duplicated in several files.** The lab DB password (`TPFblog2026`) appears in `infra/schema.sql`, `infra/openrc-blog`, and the `DB_DSN` fallback in `blog/main.go`. Admin credentials (`ADMIN_USER`/`ADMIN_PASSWORD`) appear in `blog/main.go` fallbacks and `infra/openrc-blog`. Change them together. These are lab/throwaway values committed intentionally for the assignment.
- Personal data (`Nombre`, `Apellido`, DNI, email, etc.) lives in `infra/schema.sql` and must be edited there before final submission.
- After changing the frontend you must `npm run build` (or run `build.ps1`) — the Go server only serves the committed `static/app/` bundle, never source.
- Caddy enforces a 2 MB request body limit; `handleCambiarFoto` also caps multipart uploads at 2 MB. The uploaded photo overwrites `static/foto.jpg` on the Blog CT's local disk (not the DB).
