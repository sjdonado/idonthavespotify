# IDHS (I Don't Have Spotify) — agent instructions

Bun + TypeScript server that converts a streaming-service link into links on other platforms. SSR pages via nano-jsx, fragment updates via htmx, small Stimulus controllers for client behavior.

## Start here

If you want to convert a link, read [the public agent guide](public/llms.txt) and [the API reference](API.md). For repository changes, start with the request path below. The [architecture guide](docs/architecture.md) explains how providers, fallbacks and caches interact.

Use Bun 1.4.3 or newer from the repository root. CI and Docker pin 1.4.3. Run `bun install --frozen-lockfile` before development. On a fresh checkout, run `bun run build` so static assets exist before starting the server or running integration tests. Run `bun run dev` for the asset watcher and local server on port 3000 by default.

Never open, copy, search or print environment files or secret values. Use [the operator guide](docs/self-hosting.md) for variable names and `src/config/env.ts` for their consumers. Browser journeys run with fixture configuration and require no provider credentials.

## Trace a request

| Task | Where to start | What to verify |
| --- | --- | --- |
| Change a route or API error | `src/app.ts` defines shared handlers. `src/schemas/` validates API and form input. | Exercise `tests/api.integration.test.ts`, `tests/page.integration.test.ts` and `tests/public-instance.integration.test.ts` for the relevant entry points. |
| Change a provider URL | `src/config/constants.ts` defines patterns. `src/parsers/link.ts` selects the parser for both direct and decoded links. | Check both schemas and shared links in `tests/parsers/link-parser.test.ts`. Check destination policies in `tests/utils/http-client.test.ts`. |
| Change search or matching | `src/services/search.ts` connects parsers, adapters, cache and MusicBrainz. `src/config/enum.ts` defines wire names. | Check the selected providers, match flags, sort order and fallback replacement in `tests/search.test.ts` and `tests/search-fallback.test.ts`. |
| Change the browser experience | `src/views/` contains nano-jsx views, Stimulus controllers and Tailwind CSS. `build.config.ts` bundles browser assets. | Exercise the page tests and the journeys in `e2e/search.e2e.ts`, including a shared-link reload. |
| Change runtime behavior | `src/index.ts` serves Bun routes and explicit static paths. `src/workers.ts` dispatches Worker requests. Workers Assets serves `public/` on the edge. | Check `tests/static.integration.test.ts` and `tests/workers.integration.test.ts`. Build both targets. |

## Run and interpret checks

Use `bun run test tests/parsers/link-parser.test.ts` as an example of a focused run. The test script isolates files and sets test mode. `tests/utils/http-mock.ts` stubs the HTTP client. Its error responses include the same bounded body detail used in production.

If provider snapshots are missing, `bun run test:mocks:fetch` downloads them into the ignored `tests/mocks/` paths. The PR workflow runs `bun run test:ci`, which refreshes snapshots, builds assets and runs tests. When results change, compare the provider data, match confidence and verified-first ordering before editing assertions. Keep deterministic cases for regressions.

Follow [the verification guide](docs/verification.md) for the full local sequence and browser evidence. Run `bun run typecheck:tsc` as an additional check when compiler configuration changes. The PR workflow also audits native imports, runs `node_modules/.bin/wrangler deploy --dry-run` with the locked deployment CLI and smoke-tests the compiled binary. Deployment runs on pushes to `main`.

## Conventions and easy-to-miss constraints

- Import alias `~/*` maps to `./src/*` (see `tsconfig.json`); keep it in new imports.
- JSX is nano-jsx classic runtime (`jsxFactory Nano.h`); client controllers stay plain `.js`.
- htmx is pinned via a CDN script tag in `src/views/layouts/main.tsx`; Stimulus is bundled into `public/assets/index.js` by `build.config.ts`.
- `public/assets/*.js|css` are build artifacts and gitignored; never edit them, rebuild instead.
- `tests/mocks/**/*.html|json` are gitignored snapshots: if tests fail with missing-mock errors on a fresh clone, run `bun run test:mocks:fetch` (live network) before `bun run test`.
- Always run tests through `bun run test`, not bare `bun test`.
- The sample track (`SAMPLE_LINK` in `src/views/pages/home.tsx`) is always a Spotify URL, and the README screenshot (`docs/screenshot.png`) is always that sample track's result card. Change both together when the sample changes.
- Outbound HTTP must go through `HttpClient` so tests can stub it; no direct `fetch`/`impit` calls in adapters or parsers.
- For YouTube and Bandcamp, apply the policies in `src/config/provider-urls.ts` to the parsed URL and every redirect destination. Pass the policy to `HttpClient` so it checks each hop before sending. Keep unexpected errors generic in API and browser responses.
- Upstream error bodies must reach the logs: `HttpClientError` carries a 500-char `body` snippet, and adapters log it. Never swallow a non-2xx without its body.
- Tidal has no outbound adapter: its search API needs a portal-granted entitlement that was refused (`invalid_scope` on the token, `INVALID_RESOURCE_ID` on every query), and its search pages sit behind a bot wall. Tidal links resolve through the MusicBrainz fallback instead (`src/services/musicbrainz.ts`, polite UA plus ~1s pacing per its rate rules); do not re-add a Tidal adapter without portal access. For songs the fallback looks up `/ws/2/isrc/<isrc>?inc=url-rels` first, with the ISRC taken from the verified Deezer hit (`isrc` on `SearchResultLink` is internal and never reaches responses): title searches return an arbitrary slice of equal-score recordings (71 matches, 28 tied, for the sample track on 2026-10-01). The title search remains the backup, and its relation lookups stop after `MB_BUDGET_MS` (3 s).
- Env access is centralized in `src/config/env.ts` (a lazy proxy over edge bindings, `Bun.env`, and `process.env`); read new vars there, not inline. Never read `ENV` at module scope in `src`: the first read freezes the lazy cache, which breaks per-file test env assignments the same way `tests/utils/shared.ts` does. Read it per request instead. `DISABLE_API_SEARCH` enables API denial only when its trimmed, case-insensitive value is `true`. The public Worker's `[vars]` pins the string `"true"`; self-hosted API access stays open when it is absent. Retired email-login, Plunk, and beta API-key variables are no longer read.
- `tests/utils/shared.ts` reads `ENV` at module evaluation, freezing the lazy env cache for that test file. Files that set `process.env` per-file, such as `tests/public-instance.integration.test.ts`, must not import it; inline the endpoint builder instead.
- Production image (`Dockerfile`) ships the compiled binary with static assets embedded by `--asset ./public`; no separate `public/` copy is needed.
- `public/llms.txt` is a public contract read by external agents: any change to routes, auth, URLs, adapters, or response shapes must update it in the same commit as `API.md`/`README.md`. Keep the guide concise and place the full wire contract in `API.md`. Check that the served guide and the documented example agree with the handlers.
- Markdown voice rule: `.md` files guide a stranger, so they use full explanatory prose. Terse style stays in code, comments, commit messages, and PR text. Never write terse checklist-style markdown.

## Browser verification contract

User journeys are declared in `e2e/search.e2e.ts`; targets and evidence are configured in `e2e.config.ts`. Follow `docs/verification.md` before final verification. The final sequence is typecheck, lint, existing tests, asset/binary/Worker builds, then `bun run test:e2e`, followed by the remote required checks. The full browser gate must pass all declared journeys on both targets without skips or filters. Inspect the current command's exit status and `.e2e/report.json`; a stale report left by a setup failure is not acceptance evidence. Keep reports and traces under the ignored `.e2e/` directory.

The required browser gate uses no model and no production credentials. The e2e app runs with `--no-env-file`, explicit fixture configuration, and an alternate third-party HTTP backend selected by `e2e/tsconfig.json`. Do not stub internal modules or silently replace this with a live-provider test. Phone-sized Chromium does not establish iOS Safari coverage. Live upstream availability, audio, sharing, Cloudflare challenges, and Worker-runtime behavior are separate checks when relevant to the change.

## Workers operations (public instance only)

- Deploy is CI-owned (`deploy.yml` on push to `main`); the manual equivalent is `bun run build && bun run build:workers` followed by `node_modules/.bin/wrangler deploy` from a logged-in account. `wrangler.toml` pins `nodejs_compat`, a compatibility date, Workers Assets for `public/`, and `DISABLE_API_SEARCH="true"` for the public instance. `v1` remains in migration history; `v2-remove-quota` deletes the retired `QuotaDO` class and its stored counters. There is no current Durable Object binding or exported class. Do not erase migration history or restore the old binding as a rollback: deleted data is not recoverable and a reintroduction needs a new migration plan.
- No email-provider secret controls API access. Obsolete email-login secrets are no longer read and can be removed separately by the operator. Change `DISABLE_API_SEARCH` explicitly if programmatic access should change; do not infer it from the presence of a provider credential.
- Every non-optional `readEnv` key in `src/config/env.ts` (base URLs, API keys, app IDs) must also exist as a Worker secret or var; a missing base URL makes that adapter request `undefined/...` on the edge. `APP_URL` must be the custom domain (`https://idonthavespotify.sjdonado.com`), never the `workers.dev` host, because share links are built from it. `bunx wrangler secret list` lists secret names only; non-secret variables belong under `[vars]` in `wrangler.toml`, so check both.
- GitHub deploy secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Edge deltas vs self-host: platform `fetch` instead of TLS impersonation (guarded sources may answer differently; Spotify metadata resolves via `__NEXT_DATA__` embed pages on both runtimes; Apple Music resolves via the same-host catalog chain with no audio preview), per-isolate in-memory cache (service-guard budgets stay the shared quota protection), no URL shortener (share links are always plain app URLs), no per-IP limiting in the app, and platform CPU and memory limits.
- Edge abuse protection is Bot Fight Mode plus one WAF Managed Challenge rule (the Free plan allows five custom rules; this deployment uses one), because only the edge can judge all isolates together. Create it under Security > WAF > custom rules:
  - Rule name: `idhs-search-challenge`
  - Expression: `(http.host eq "idonthavespotify.sjdonado.com" and http.request.uri.path in {"/search" "/api/search" "/verify"})` (host-scoped so other hostnames in the zone stay untouched)
  - Action: Managed Challenge (suspicious traffic faces an automatic challenge, interactive or not by signal; humans pass through)
  - `/` is deliberately not challenged, even though `?id=` share loads run full searches. Observed on iOS Safari (2026-09-30): after a challenged load of `/`, a reload following a search prompts to resubmit a form, and the resubmission reached the worker as `GET /` without `?id=` (seen in `wrangler tail`), so the page came back empty. A local reproduction with a POST-loaded page re-POSTed on reload after both `history.replaceState` and `pushState`, so switching the htmx URL header does not help.
  - `/verify` exists for flagged visitors: a challenge page cannot be solved inside an htmx request, so on a `cf-mitigated: challenge` response to `/search` the page navigates to `/verify?next=<current path>`. The WAF rule challenges that GET, and the route redirects back to the same-origin `next`, which keeps the history entry a plain GET. Before leaving, the page stores the typed link in `sessionStorage` (`idhs:resume-link`); on return to that same path within two minutes it refills the input and resubmits once. If that resumed search is challenged again, the page shows a toast instead of a second `/verify` trip; later searches on the page go through `/verify` normally.
- Share links load in two phases (`src/app.ts`, GET `/`). The page goes out after only the source metadata (non-Spotify sources also run the Spotify adapter to fill a missing cover or audio preview; the MusicBrainz fallback stays off there, because its title search could put a wrong recording's cover and preview in the meta tags), so link-preview crawlers get title, image, and `og:audio` without waiting for every service; an in-card loader then fetches `/?id=<id>&rows=1`, which runs the full search and returns only the rows. Both requests stay on `/`, outside the WAF rule. On the edge the second request may land on another isolate and refetch the source metadata (per-isolate cache); that cost is accepted.
- Floods die at the edge before consuming worker quota or subrequests; per-service circuit breakers stay the final fuse for upstream quotas. Keep Bot Fight Mode on (free) for known-bot junk, and tighten or add Under Attack Mode only as incident response.

## Public access decisions

The email wall and its unused implementation are removed. Browser search and shared links remain open; `DISABLE_API_SEARCH="true"` makes the public API return the existing 403 with `auth: "api-key"` before validation or upstream calls. That field is a compatibility hint, not an API-key implementation. Retired login endpoints still return 410 and `gate.enabled` stays false in status responses. API-key account UI and Plunk-based login belong to a separate future feature, not dormant source files. If abuse persists past the edge challenge, prefer a Turnstile widget on the search form rather than reviving the retired email wall.

## Spotify TOTP compatibility
- Spotify TOTP uses WebCrypto (`crypto.subtle` HMAC-SHA1), never `node:crypto`/`Buffer` in `generateTotp` (async). The decimal-concatenated secret quirk is preserved byte-identically and pinned by `tests/spotify-totp.test.ts` against a `node:crypto` reference.
