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

| Part              | Where             | Runs on                   | Status    |
| ----------------- | ----------------- | ------------------------- | --------- |
| Website           | `apps/web`        | GitHub Pages (static)     | working   |
| API proxy         | `apps/worker`     | Cloudflare Workers        | deployed  |
| Widget runtime    | `packages/widget` | Scriptable on iPadOS      | working   |
| Config schema     | `packages/config` | all three (shared source) | built     |
| osu! data mapping | `packages/osu`    | worker + widget           | built     |
| Interim widget    | `legacy/`         | Scriptable on iPadOS      | available |

### Website (`apps/web`)

A Next.js 16 static export (`output: "export"`) built with React 19, Tailwind CSS 4 and
[`@haruhimemoe/ui`](https://www.npmjs.com/package/@haruhimemoe/ui). It has no server code: every
request goes from the browser to the Worker. The build writes plain HTML to `apps/web/out`, with
`basePath` taken from `NEXT_PUBLIC_BASE_PATH` (`/osu-widget` on GitHub Pages) and trailing slashes
so every page is a folder with an `index.html`.

- **Pages:** `/` (what the widget is, the four sizes drawn by the real layouts with a sample
  player, how it works), `/builder/`, `/install/` (the full guide: copying, a file through
  iCloud Drive, the home screen, several widgets, changing settings, every error message the
  widget can show, what it sends), a 404 page, and `/osu-widget.js`.
- **Look:** the kit's dark theme with the widget's own palette. Surfaces and text use the hue of
  the widget background (`--hue: 263`); highlights use the widget's pink (`--accent-hue: 330`),
  set by redefining the kit's `h1`/`h2` tokens in `globals.css`. Nunito via `next/font`.
- **Account:** a username, numeric id or osu! profile link (`@name` forces a name lookup for
  numeric names), looked up through the Worker. The builder keeps the numeric id. Until an
  account is picked, the preview shows a fictional sample player.
- **Builder:** game mode, widget size, what each slot of that size's layout shows (each size keeps
  its own choices), five palettes plus six editable colors, background (gradient, solid, profile
  cover or an https image, with a darkening slider) and refresh interval.
- **Live preview:** `@owb/widget` has a second Platform that builds a tree of widgets, stacks,
  texts, images and spacers, and records each `DrawContext` as drawing operations. The site turns
  the tree into flexbox HTML following Scriptable's rules (stacks horizontal and top-aligned by
  default, size 0 is automatic, fixed frames center their content, flexible spacers take the free
  space, single-line texts shrink to their minimum scale before "…") and replays drawings on
  `<canvas>`. Previews for 13", 11" and mini iPads, fit or actual size. It is an approximation:
  the browser's system font and rendering differ from iPadOS.
- **Install:** four steps in the builder: get Scriptable, **Copy script** or **Download .js**,
  paste it into a new script (with an `scriptable:///add` button that opens Scriptable on the
  iPad), add the widget. The config code alone is offered too, for the widget's Parameter field.
- **Script:** every site build runs `scripts/build-widget.mjs` first (`predev`/`prebuild`), which
  bundles `packages/widget` into `public/osu-widget.js`, pointed at the same Worker as the site
  (`src/lib/defaults.json`, overridable with `NEXT_PUBLIC_API_BASE_URL`). The builder fetches it
  and writes the config code into its one `const CONFIG_CODE = "";` line with `withConfigCode`
  from `@owb/widget`, which validates the code and refuses anything that isn't that script.

The builder state is the config code itself: it lives in the page URL (`/builder/#v1.…`, a link
that restores everything) and in `localStorage`, and is restored from either on the next visit.

### Worker (`apps/worker`)

A Cloudflare Worker between the clients and the osu! API. It holds the only copy of the osu!
credentials (as Worker secrets) and has no database.

| Endpoint                                                         | Returns                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------- |
| `GET /v1/users/{id \| @username}?mode=osu\|taiko\|fruits\|mania` | The profile the widget draws (`mode` defaults to `osu`) |
| `GET /v1/health`                                                 | `{ "ok": true, "api": "1" }`                            |

- **Profile:** the osu! API v2 user normalized to what the widget draws, with histories cut to the
  last 90 days and 12 months. Usernames go to osu! as `@name`; ids are 1 to 2147483647.
- **Token:** client credentials grant with the `public` scope. It lives only in the Worker's memory,
  is renewed 5 minutes before it expires and once right after a `401`, and concurrent requests share
  one token request. It is never stored, logged or returned.
- **Cache:** profiles are kept in memory and in the Cloudflare Cache API (per data center) for
  24 hours and count as fresh for 10 minutes. Concurrent requests for the same user share one osu!
  call. A username lookup also fills the id entry. "User not found" is remembered for 5 minutes.
  The `X-Cache` response header says `HIT`, `MISS` or `STALE`.
- **When osu! fails** (5xx, 429, timeout after 8 s, invalid response), the last copy is served as
  `STALE`; with no copy the Worker answers `upstream_error`.
- **Limits:** paths, ids, usernames and modes are validated before anything else; `/v1/users` is
  rate limited to about 60 requests per minute per IP (Cloudflare's rate limiting binding,
  approximate and per location). CORS headers are only sent to origins in `ALLOWED_ORIGINS`.
- **Errors:** JSON `{ "error": { "code", "message" } }`, with `Cache-Control: no-store` and
  `Retry-After` where it applies:

| Code                 | Status  | When                                                    |
| -------------------- | ------- | ------------------------------------------------------- |
| `invalid_request`    | 400     | Bad user id, username or mode                           |
| `not_found`          | 404     | Unknown endpoint                                        |
| `method_not_allowed` | 405     | Anything but `GET`, `HEAD` or `OPTIONS`                 |
| `user_not_found`     | 404     | No such user in that mode, or the account is restricted |
| `rate_limited`       | 429     | Too many requests from one IP                           |
| `upstream_error`     | 502/503 | osu! is down, slow or rate limiting                     |
| `server_error`       | 500     | Missing or rejected osu! credentials                    |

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
  worker/       Cloudflare Worker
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

### Running the Worker locally

```sh
cp apps/worker/.dev.vars.example apps/worker/.dev.vars   # then fill in your osu! client id/secret
npm run dev -w @owb/worker                                # http://localhost:8787/v1/health
```

### Deploying the Worker

Needs a Cloudflare account (the free plan is enough) and an osu! OAuth application
(osu.ppy.sh → Settings → OAuth → New OAuth Application; the callback URL can stay empty).

```sh
cd apps/worker
npx wrangler login                        # opens the browser once
npx wrangler secret put OSU_CLIENT_ID     # paste when asked; never in a file or a command line
npx wrangler secret put OSU_CLIENT_SECRET
npx wrangler deploy                       # prints https://osu-widget-api.<subdomain>.workers.dev
```

Check it: `/v1/health` answers `{"ok":true,...}`, and requesting the same `/v1/users/{id}` twice
shows `X-Cache: MISS` then `X-Cache: HIT`. `ALLOWED_ORIGINS` in
[`apps/worker/wrangler.jsonc`](apps/worker/wrangler.jsonc) must list the website's origin.
The rate limiter uses `namespace_id` `1001`; change it if another Worker in the account already does.

### Running the website locally

```sh
npm run dev -w @owb/web     # http://localhost:3000
```

It calls the deployed Worker unless `NEXT_PUBLIC_API_BASE_URL` points elsewhere.

### Deploying the website

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) builds `apps/web` on every push to
`main` and publishes `apps/web/out` to GitHub Pages. In the repository settings, **Pages → Source**
must be **GitHub Actions**. The base path and the Worker URL default to this repository's values;
a fork sets the repository variables `SITE_BASE_PATH` and `API_BASE_URL` instead.

## License

[MIT](LICENSE)
