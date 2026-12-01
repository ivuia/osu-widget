# osu-widget

An osu! profile widget for the iPad home screen, built with [Scriptable](https://scriptable.app).
Pick your account, size, stats and colors on the website, then paste one script into Scriptable.

**[Website](https://ivuia.github.io/osu-widget/)** ·
**[Builder](https://ivuia.github.io/osu-widget/builder/)** ·
**[Install guide](https://ivuia.github.io/osu-widget/install/)**

Not affiliated with osu! or ppy Pty Ltd.

## Using it

1. Install [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) on your iPad (free).
2. Open the [builder](https://ivuia.github.io/osu-widget/builder/), enter your osu! username, and
   choose the size, stats, colors and background.
3. Tap **Copy script**, paste it into a new Scriptable script named `osu-widget`, and add a
   Scriptable widget to your home screen with that script.

The [install guide](https://ivuia.github.io/osu-widget/install/) covers installing from a file,
several widgets, changing settings later and every message the widget can show. The widget
only reads your public osu! profile: no osu! password, no account on the site.

## Architecture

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

| Part              | Where             | Runs on                                     |
| ----------------- | ----------------- | ------------------------------------------- |
| Website           | `apps/web`        | GitHub Pages (static)                       |
| API proxy         | `apps/worker`     | Cloudflare Workers                          |
| Widget runtime    | `packages/widget` | Scriptable on iPadOS                        |
| Config schema     | `packages/config` | website, Worker and widget                  |
| osu! data mapping | `packages/osu`    | Worker, widget and website                  |
| Earlier scripts   | `legacy/`         | Scriptable (superseded, kept for reference) |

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
  paste it into a new script (with a `scriptable:///add` button that opens Scriptable on the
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

TypeScript bundled with esbuild into one dependency-free, readable `.js` file that is pasted into
Scriptable. Every user runs the same script; only its `const CONFIG_CODE = "…";` line differs.

- **Config:** read from the config code in the script. The same code pasted into the widget's
  _Parameter_ field overrides it, so one script can drive several widgets.
- **Data:** fetches the profile from the Worker (`GET /v1/users/{id}?mode=…`, 20 s timeout). It
  needs no osu! credentials.
- **Layouts:** small, medium, large and extra large, sized per iPad screen class (13", 11", mini),
  with rank history, monthly playcount and grade distribution graphs. `extraLargePortrait` uses the
  large layout; Lock Screen sizes show a notice.
- **Background:** gradient, solid color, the player's osu! profile cover or an https image, drawn
  aspect-filled under a darkening overlay. A background image that fails to load falls back to the
  gradient.
- **Offline:** keeps the avatar (downloaded again only when its URL changes), the background image
  and the last good profile in Scriptable's documents folder (`osu-widget/`). When the network,
  osu! or the Worker fails, it draws the cached profile and retries after 15 minutes; with nothing
  cached it draws an error widget.
- **Refresh:** asks iPadOS to refresh after the configured interval (15–720 minutes). iPadOS decides
  the actual time.

The layout code never calls Scriptable directly: it receives the Scriptable classes it uses
(`ListWidget`, `DrawContext`, `Color`…) as a parameter, so the same code runs in Scriptable, in the
browser preview and in tests. `src/runtime/main.ts` is the only file that touches Scriptable's
globals.

### Shared packages

- `packages/config`: the configuration schema, defaults, validation, layout slots, the versioned
  config code encoder and decoder, and migrations between versions.
- `packages/osu`: the profile shape the widget draws (the Worker → widget contract), the normalizer
  that builds it from an osu! API v2 user, the tolerant parser the widget reads it with, and the
  fictional sample player.

Internal packages are named `@owb/*` and export TypeScript source. Each consumer (Next.js, Wrangler,
esbuild, Vitest) compiles them, so they have no build step of their own.

### Security

- The osu! Client ID and Client Secret exist only as Worker secrets (`wrangler secret put`). They
  are never in the repository, the static site, `NEXT_PUBLIC_*` variables or generated scripts;
  the bundle test fails if the built script mentions credentials, the Keychain or the osu! token
  endpoint.
- Config codes and generated scripts contain only public data (osu! user id, mode) and display
  preferences. Codes use only `A–Z a–z 0–9 - _ .` and are validated before they are written into a
  script.
- Image links must be `https` URLs of at most 300 characters with no quotes, spaces or angle
  brackets; profile images from osu! are only used when they are `https`.
- The Worker validates every input before calling osu!, rate limits per IP, and sends CORS headers
  only to listed origins. Logs never contain the token or the secret.
- The site has no accounts, cookies or analytics. The builder keeps its settings in the page URL
  and `localStorage` only.
- CI runs a gitleaks scan over the full git history. Reviewed false positives are listed in
  `.gitleaksignore`.

### Repository layout

```
apps/
  web/          website: pages, builder, preview renderer, install guide
  worker/       Cloudflare Worker
packages/
  config/       configuration schema and codec
  osu/          osu! profile shape, normalizer and sample player
  widget/       layouts, rendering, preview platform, script generator, Scriptable entry point
legacy/         the original 3.1 widget (sanitized) and the interim 3.2
.github/        CI and Pages workflows
```

## Widget configuration

A widget's settings are a `WidgetConfig` (`packages/config/src/schema.ts`):

| Field                 | Values                                                        | Default         |
| --------------------- | ------------------------------------------------------------- | --------------- |
| `userId`              | osu! user id, 1–2147483647                                    | required        |
| `mode`                | `osu`, `taiko`, `fruits`, `mania`                             | `osu`           |
| `family`              | `small`, `medium`, `large`, `extraLarge` (preview in the app) | `medium`        |
| `colors`              | `bg1`, `bg2`, `accent`, `text`, `muted`, `line` as `#RRGGBB`  | the 3.1 palette |
| `background.kind`     | `gradient`, `solid`, `cover`, `image`                         | `gradient`      |
| `background.imageUrl` | https URL, only for `image`                                   | `null`          |
| `background.dim`      | overlay opacity over an image, 0–90 (%)                       | `60`            |
| `slots`               | per size, what each slot shows (below)                        | the 3.1 layouts |
| `refreshMinutes`      | 15–720                                                        | `30`            |
| `sizeOverrides`       | per size, `{ w, h }` in points, 40–1400                       | none            |

### Slots

| Size         | Slots in order (kind: default)                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `small`      | `hero` (stat: pp), `footerStart` (stat: globalRank), `footerEnd` (stat: accuracy)                                                                                                                                                                             |
| `medium`     | `hero` (pp), `metricStart` (globalRank), `metricEnd` (countryRank), `chart` (chart: rankHistory), `footerStart` (accuracy), `footerEnd` (playCount)                                                                                                           |
| `large`      | `hero` (pp), `metricStart` (globalRank), `metricEnd` (countryRank), `chart` (rankHistory), `rowStart` (accuracy), `rowEnd` (playCount)                                                                                                                        |
| `extraLarge` | `hero` (pp), `metricStart` (globalRank), `metricEnd` (countryRank), `chart` (rankHistory), `stat1`–`stat4` (accuracy, playCount, maxCombo, playTime), `chartStart` (monthlyPlaycount), `chartEnd` (grades), `barStart` (bar: accuracy), `barEnd` (bar: level) |

- **stat:** `pp`, `globalRank`, `countryRank`, `accuracy`, `playCount`, `maxCombo`, `playTime`, `level`
- **chart:** `rankHistory` (falls back to monthly plays when there is no history, unless monthly
  plays has its own slot), `monthlyPlaycount`, `grades`
- **bar:** `accuracy`, `level`
- Every slot also takes `none`, which leaves its space out.

### Config codes

A config code is `v1.` followed by base64url (no padding) of a compact JSON object holding only
what differs from the defaults:

| Key | Field                 | Encoding                                           |
| --- | --------------------- | -------------------------------------------------- |
| `u` | `userId`              | number (always present)                            |
| `m` | `mode`                | mode name                                          |
| `f` | `family`              | `s`, `m`, `l`, `x`                                 |
| `c` | `colors`              | the six colors as 36 hex digits, in field order    |
| `b` | `background.kind`     | `g`, `s`, `c`, `i`                                 |
| `i` | `background.imageUrl` | URL                                                |
| `d` | `background.dim`      | number                                             |
| `s` | `slots`               | per size (`s`/`m`/`l`/`x`), one character per slot |
| `r` | `refreshMinutes`      | number                                             |
| `z` | `sizeOverrides`       | per size, `[w, h]`                                 |

For example, the defaults for user 2 are `v1.eyJ1IjoyfQ` (`{"u":2}`). Unknown keys are ignored, so
new optional fields don't need a new version. A code from a newer version is refused with a message
asking for an updated script; older versions are upgraded through `MIGRATIONS` in
`packages/config/src/codec.ts`.

## osu! API

The Worker uses the [osu! API v2](https://osu.ppy.sh/docs/index.html) with an OAuth application
of its own:

- Create it at osu.ppy.sh → Settings → **OAuth** → **New OAuth Application**. Any name works; the
  callback URL can stay empty. Its Client ID and Client Secret become the Worker secrets
  `OSU_CLIENT_ID` and `OSU_CLIENT_SECRET`.
- Grant: client credentials, scope `public` only. No user signs in; only public profiles are read.
- Calls: `POST /oauth/token` and `GET /api/v2/users/{id or @name}/{mode}`. Nothing else.
- osu! asks for at most 60 requests per minute and no polling of the same user more than once a
  minute. The 10-minute profile cache and the per-IP limit keep the Worker well below that; one
  widget refreshing every 30 minutes costs at most 2 osu! calls an hour. The terms ask to get in
  touch before serious long-term use.
- The docs don't list error codes; the Worker treats `404` as user not found or restricted,
  `401` as an expired token (renewed once), `429` and `5xx` as osu! being unavailable.

## Development

Requires Node.js 22.12 or later (`.node-version`).

```sh
npm install
npm run check   # lint + typecheck + tests
```

| Script                         | What it does                                          |
| ------------------------------ | ----------------------------------------------------- |
| `npm run lint`                 | Biome lint and format check                           |
| `npm run format`               | Apply Biome fixes and formatting                      |
| `npm run typecheck`            | TypeScript in every workspace                         |
| `npm test`                     | Vitest, every package                                 |
| `npm run dev -w @owb/web`      | Website at http://localhost:3000                      |
| `npm run build -w @owb/web`    | Static site in `apps/web/out`, with the widget script |
| `npm run dev -w @owb/worker`   | Worker at http://localhost:8787                       |
| `npm run build -w @owb/widget` | Widget script in `packages/widget/dist`               |

### Environment variables

Placeholders are in [`.env.example`](.env.example). Secrets never go in the repository.

| Variable                   | Used by                       | Set in                                                 | Secret |
| -------------------------- | ----------------------------- | ------------------------------------------------------ | ------ |
| `OSU_CLIENT_ID`            | Worker                        | `wrangler secret put`; `apps/worker/.dev.vars` locally | yes    |
| `OSU_CLIENT_SECRET`        | Worker                        | `wrangler secret put`; `apps/worker/.dev.vars` locally | yes    |
| `ALLOWED_ORIGINS`          | Worker (CORS)                 | `vars` in `apps/worker/wrangler.jsonc`                 | no     |
| `NEXT_PUBLIC_API_BASE_URL` | Website and its widget script | build environment; Pages variable `API_BASE_URL`       | no     |
| `NEXT_PUBLIC_BASE_PATH`    | Website                       | build environment; Pages variable `SITE_BASE_PATH`     | no     |
| `WIDGET_API_BASE_URL`      | `packages/widget` build       | build environment                                      | no     |

Without `NEXT_PUBLIC_API_BASE_URL`, the website and the script it publishes use the Worker in
`apps/web/src/lib/defaults.json`.

### Tests

| Suite                            | Covers                                                                                    |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| `packages/config`                | Validation of every field, slot encoding, base64url, config code round trips and refusals |
| `packages/osu`                   | Normalizing osu! API users (missing fields, deprecated accuracy, histories), parsing      |
| `packages/widget` parity         | The original 3.1 script and the port draw identical Scriptable calls, every size and iPad |
| `packages/widget` units, runtime | Formatting, sizes, chart geometry, slots, config sources, offline cache, Worker errors    |
| `packages/widget` bundle         | The built script runs like Scriptable would, has no credentials; the config generator     |
| `packages/widget` preview        | The preview tree matches the Scriptable rendering                                         |
| `apps/worker`                    | Routing, validation, CORS, tokens, caching, stale copies, osu! failures, rate limiting    |
| `apps/web`                       | Account input, Worker client, builder state, palette contrast, the home page sizes        |
| `legacy`                         | The interim 3.2 script's credential and token flows                                       |

CI ([`ci.yml`](.github/workflows/ci.yml)) runs lint, typecheck and tests, builds the site and
bundles the Worker without deploying, and runs the secret scan, on every push and pull request.

## Deployment

### 1. The Worker

Needs a Cloudflare account (the free plan is enough) and the osu! OAuth application above.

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

### 2. The website

[`pages.yml`](.github/workflows/pages.yml) builds `apps/web` on every push to `main` and publishes
`apps/web/out` to GitHub Pages, with the widget script at `/osu-widget.js`. In the repository
settings, **Pages → Source** must be **GitHub Actions**.

### Forks and self-hosting

Deploy your own Worker, add your site's origin to its `ALLOWED_ORIGINS`, and set the repository
variables `API_BASE_URL` (your Worker) and `SITE_BASE_PATH` (`/<your repo>`, or `/` for a custom
domain). Scripts made by your site then talk to your Worker. Update the links in
`apps/web/src/lib/site.ts` and the default in `apps/web/src/lib/defaults.json`.

## Earlier scripts

`legacy/osu-widget-3.1.js` is the original widget, with its credentials and username replaced by
placeholders. `legacy/osu-widget-3.2.js` was an interim version that kept the osu! credentials in
the Scriptable Keychain. Both are superseded by the script from the builder, which needs no
credentials.

If you used 3.2, delete that script and remove what it stored by running this once in a new
Scriptable script (then delete it):

```js
for (const key of [
  "osu_widget_client_id",
  "osu_widget_client_secret",
  "osu_v32_token",
  "osu_v32_expiry",
]) {
  if (Keychain.contains(key)) Keychain.remove(key);
}
```

## Contributing

Issues and pull requests are welcome.

- Run `npm run check` before pushing; CI runs it too, plus the site build and the secret scan.
- TypeScript is strict everywhere. Code in `packages/*/src` and `apps/worker/src` can't use Node.js
  APIs (Biome enforces it), because it runs in Scriptable, the browser or Cloudflare.
- Layout changes must keep the parity tests passing, or update them on purpose: they are what
  proves the widget still draws what it should.
- Add tests with every behavior change. Keep pull requests to one topic.
- Never commit credentials, tokens or personal account data. Secrets go in `wrangler secret`, and
  `.env`/`.dev.vars` files are ignored.
- A change to the config code format needs a new `CONFIG_VERSION` and a migration, unless it only
  adds an optional field with a default.
- Report security problems privately through GitHub's security advisories rather than in a
  public issue.

## License

[MIT](LICENSE). osu! is a trademark of ppy Pty Ltd; this project is not affiliated with it.
