# osu-widget

Build a customizable osu! profile widget for [Scriptable](https://scriptable.app) on iPadOS:
pick your account, size, colors and stats on the website, then install it in Scriptable.

> **Status: early development.** The website and backend don't exist yet.
> Until they do, use the interim script in [`legacy/osu-widget-3.2.js`](legacy/osu-widget-3.2.js).
> Setup instructions are in the comment at the top of the script.

Not affiliated with osu! or ppy Pty Ltd.

## Architecture

Parts marked _planned_ are not implemented yet.

```mermaid
flowchart LR
  user([iPad user])
  subgraph pages[GitHub Pages]
    web[Website<br/>builder + preview]
  end
  subgraph cf[Cloudflare]
    worker[Worker<br/>API proxy + cache]
  end
  subgraph ipad[iPad]
    widget[Scriptable widget]
  end
  osu[(osu! API v2)]

  user --> web
  web -- profile lookup --> worker
  web -. script + config code .-> widget
  widget -- profile by id + mode --> worker
  worker -- client credentials --> osu
```

| Part              | Where             | Runs on                   | Status                  |
| ----------------- | ----------------- | ------------------------- | ----------------------- |
| Website           | `apps/web`        | GitHub Pages (static)     | planned                 |
| API proxy         | `apps/worker`     | Cloudflare Workers        | planned                 |
| Widget runtime    | `packages/widget` | Scriptable on iPadOS      | built, needs the Worker |
| Config schema     | `packages/config` | all three (shared source) | built                   |
| osu! data mapping | `packages/osu`    | worker + widget           | built                   |
| Interim widget    | `legacy/`         | Scriptable on iPadOS      | available               |

### Website (`apps/web`)

A Next.js 16 static export built with React 19, Tailwind CSS 4 and
[`@haruhimemoe/ui`](https://www.npmjs.com/package/@haruhimemoe/ui). It has no server code: every
request goes from the browser to the Worker.

- **Account:** looks up a username or user id through the Worker and keeps the numeric id.
- **Builder:** widget size (small, medium, large, extra large), game mode, colors, background and the
  stats shown in each slot of the layout.
- **Live preview:** runs the widget's own layout code through a shim that turns Scriptable calls
  (`addStack`, `addText`, `addSpacer`, `addImage`, `DrawContext`) into DOM elements and `<canvas>`.
  The preview is an approximation of the real widget (system fonts and iPadOS rendering differ).
- **Install:** shows the script to copy, the config code and a step-by-step Scriptable guide.

Builder state lives in the URL and in `localStorage`.

### Worker (`apps/worker`)

A Cloudflare Worker between the clients and the osu! API. It holds the only copy of the osu!
credentials (as Worker secrets) and has no database.

- `GET /v1/users/{id | @username}?mode=osu|taiko|fruits|mania` returns a trimmed, normalized
  profile: only the fields the widget draws, with histories cut to the lengths the layouts use.
- **Token:** client credentials grant with the `public` scope, cached until shortly before
  `expires_in` and renewed after a `401`.
- **Cache:** each `id + mode` response is cached for 10 minutes. If osu! fails, the stale copy is
  served.
- **Limits:** input is validated (id, username format, mode), requests are rate limited per IP, and
  CORS only allows the website's origin.
- **Errors:** JSON `{ "error": { "code", "message" } }` with `invalid_request` (400),
  `user_not_found` (404), `rate_limited` (429) and `upstream_error` (502/503).

### Widget runtime (`packages/widget`)

TypeScript bundled with esbuild into one dependency-free, readable `.js` file
(`packages/widget/dist/osu-widget.js`) that is pasted into Scriptable. Every user runs the same
script; only its `const CONFIG_CODE = "…";` line differs.

- **Config:** read from the config code in the script (`v1.…`). The same code pasted into the
  widget's _Parameter_ field overrides it, so one script can drive several widgets.
- **Data:** fetches the profile from the Worker (`GET /v1/users/{id}?mode=…`). It needs no osu!
  credentials.
- **Layouts:** small, medium, large and extra large, sized per iPad screen class (13", 11", mini),
  with rank history, monthly playcount and grade distribution graphs. `extraLargePortrait` uses the
  large layout; Lock Screen sizes show a notice.
- **Slots:** each layout has fixed slots for a statistic, a chart or a progress bar. The config picks
  what each slot shows, or leaves it empty. The defaults draw the original 3.1 layouts.
- **Background:** gradient, solid color, the player's osu! profile cover or an https image, with a
  dimming overlay. A background image that fails to load falls back to the gradient.
- **Offline:** caches the avatar (downloaded again only when its URL changes) and the last good
  profile. When the network, osu! or the Worker fails, it draws the cached profile and retries after
  15 minutes; with nothing cached it draws an error widget.
- **Refresh:** asks iPadOS to refresh after the configured interval (15–720 minutes). iPadOS decides
  the actual time.

The layout code never calls Scriptable directly: it receives the Scriptable classes it uses
(`ListWidget`, `DrawContext`, `Color`…) as a parameter, so the same code can run in the browser.

### Shared packages

- `packages/config`: the configuration schema, defaults, validation, layout slots, the versioned
  config code encoder and decoder, and migrations between versions. A config code is `v1.` followed
  by base64url-encoded JSON holding only the fields that differ from the defaults. The website, the
  Worker and the widget all import it.
- `packages/osu`: the profile shape the widget draws (the Worker → widget contract), the normalizer
  that builds it from an osu! API v2 user, and the tolerant parser the widget reads it with.

Internal packages are named `@owb/*` and export TypeScript source. Each consumer (Next.js, Wrangler,
esbuild, Vitest) compiles them, so they have no build step of their own.

### Security

- The osu! Client ID and Client Secret exist only as Worker secrets (`wrangler secret put`). They
  are never in the repository, the static site, `NEXT_PUBLIC_*` variables or generated scripts.
- Config codes and generated scripts contain only public data (osu! user id, mode) and display
  preferences.
- CI runs a gitleaks scan over the full git history.

### Repository layout

```
apps/
  web/          website (planned)
  worker/       Cloudflare Worker (planned)
packages/
  config/       configuration schema and codec
  osu/          osu! profile shape and normalizer
  widget/       layouts, rendering and the Scriptable entry point
legacy/         original 3.1 widget (sanitized) and the interim 3.2
.github/        CI workflows
```

## Development

Requires Node.js 22.12 or later.

```sh
npm install
npm run check   # lint + typecheck + tests
```

| Script              | What it does                     |
| ------------------- | -------------------------------- |
| `npm run lint`      | Biome lint and format check      |
| `npm run format`    | Apply Biome fixes and formatting |
| `npm run typecheck` | TypeScript in every workspace    |
| `npm test`          | Vitest                           |

Build the widget script (the Worker URL is baked in and is public):

```sh
WIDGET_API_BASE_URL=https://your-worker.workers.dev npm run build -w @owb/widget
```

The widget tests run the original 3.1 script and the new layouts against the same recording
stand-in for Scriptable and require identical drawing calls for every size and screen class.

Secrets never go in the repository. See [`.env.example`](.env.example) for the variables and where each one belongs.
CI runs a gitleaks scan over the full history.

## License

[MIT](LICENSE)
