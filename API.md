# I Don't Have Spotify API

Use a [self-hosted instance](docs/self-hosting.md) for programmatic conversion. The examples assume a configured server at `http://localhost:3000`. Replace that origin with your own server's address.

The [public website](https://idonthavespotify.sjdonado.com/) accepts browser searches and shared links without login. It disables JSON search. If you have only the public site, direct the user to paste their link there. The browser form, shared-page fragments and Cloudflare verification route return browser content and cannot substitute for the JSON API.

## Convert a link

Send `POST /api/search?v=1` with `Content-Type: application/json`. The version and the `link` field are required. Keep the complete HTTPS link, including the query string. For example, Apple uses `?i=` to identify a track within an album or an episode within a show.

```bash
curl -sS 'http://localhost:3000/api/search?v=1' \
  -H 'Content-Type: application/json' \
  --data '{"link":"https://open.spotify.com/track/0nrRP2bk19rLc0orkWPQk2","adapters":["deezer"]}'
```

The optional `adapters` array uses case-sensitive destination names. Omit it to try all applicable services. Specify only the destinations you need to conserve shared upstream budgets. An empty array requests metadata with no destination rows. Include the source service if you want its row in a filtered response.

### Read a successful response

This HTTP 200 example uses the repository's offline fixtures, which supply a local placeholder image. Live images, previews and matches vary.

```json
{
  "id": "b3Blbi5zcG90aWZ5LmNvbS90cmFjay8wbnJSUDJiazE5ckxjMG9ya1dQUWsy",
  "type": "song",
  "title": "Wake Me Up",
  "description": "Avicii · Song · 2013",
  "image": "http://localhost:3000/assets/favicon.ico",
  "source": "https://open.spotify.com/track/0nrRP2bk19rLc0orkWPQk2",
  "universalLink": "http://localhost:3000?id=b3Blbi5zcG90aWZ5LmNvbS90cmFjay8wbnJSUDJiazE5ckxjMG9ya1dQUWsy",
  "links": [
    {
      "type": "deezer",
      "url": "https://www.deezer.com/track/67238741",
      "isVerified": true,
      "notAvailable": false
    }
  ]
}
```

**For an exact Apple Music track, share the original `source` URL.** Apple Music album links with different track IDs share an album-level cache entry. Until it expires, the result and share page can show another track from the same album, even when `i` comes first.

Share links preserve only the first query parameter. For example, an Apple Podcasts URL ending in `?l=en&i=456` can reopen the show because the share ID drops the episode identifier. Submit `?i=456&l=en` to retain that identifier in `universalLink`. If the item requires multiple parameters, share `source` directly.

Treat `id` as opaque. The server builds `universalLink` from its configured `APP_URL`, so recipients must be able to reach that origin. The browser loads metadata first and destination rows separately.

The top-level `type` describes the content. Possible values are `song`, `album`, `artist`, `podcast` (one episode), `show` (a series) and `playlist`. Some providers recognize playlists, but matching is best effort. A playlist result links to a collection and does not transfer its tracks. Render `title` and `description` as text. Display `image` and the preview `audio` only when present.

Find a destination by `links[].type`. A successful search can return partial results or an empty array. Skip any row with `notAvailable: true` or no usable URL. Prefer `isVerified: true`, which marks the source or a confident match. It cannot guarantee playback or regional access. Label other candidates as possible matches. Both flags are optional.

### Choose a provider

The table shows representative HTTPS inputs. Replace angle-bracket placeholders with values from a provider link. A recognized URL can still fail if the provider withholds metadata.

| Provider | Example input | Destination name |
| --- | --- | --- |
| Spotify | `https://open.spotify.com/track/<id>` or `https://spotify.link/<id>` | `spotify` |
| YouTube and YouTube Music | `https://www.youtube.com/watch?v=<id>`, `https://youtube.com/watch?v=<id>`, `https://music.youtube.com/watch?v=<id>` or `https://youtu.be/<id>` | `youTube` |
| Apple Music | `https://music.apple.com/us/album/<name>/<id>?i=<track-id>` | `appleMusic` |
| Deezer | `https://www.deezer.com/track/<id>` | `deezer` |
| SoundCloud | `https://soundcloud.com/<user>/<track>` or `https://on.soundcloud.com/<id>` | `soundCloud` |
| Tidal | `https://tidal.com/browse/track/<id>` | `tidal` |
| Qobuz | `https://open.qobuz.com/album/<name>/<id>` | `qobuz` |
| Bandcamp | `https://<artist>.bandcamp.com/track/<name>` | `bandcamp` |
| Pandora | `https://www.pandora.com/artist/<name>/AR<id>` | `pandora` |
| JioSaavn | `https://www.jiosaavn.com/song/<name>/<id>` | `jiosaavn` |
| Apple Podcasts | `https://podcasts.apple.com/us/podcast/<name>/id<show-id>?i=<episode-id>` | `applePodcasts` |
| Google Music Share | `https://share.google/<id>` or `https://www.google.com/gasearch?<query>` | Input only |

For podcasts and shows, request `podcastFeed` for an RSS feed. For the `invidious` destination, request `["youTube","invidious"]` together when the source is elsewhere. The app builds the redirect link from an available YouTube result. Tidal matches for other sources depend on MusicBrainz. See [how matching works](docs/architecture.md) for fallback behavior.

## Handle failures

Check the HTTP status and content type before parsing JSON. Cloudflare may serve a browser challenge before the request reaches the public Worker. Application errors carry an `error` string. Branch on status because wording may change.

| Status | Meaning and next step |
| --- | --- |
| 400 | Check `v=1`, the provider URL and adapter spelling. Correct the request before retrying. |
| 403 | The operator disabled API search. Use an enabled self-hosted instance. |
| 410 | The legacy POST routes `/api/auth/request-code` and `/api/auth/verify-code` are retired. Remove those calls. |
| 500 | Search failed unexpectedly. Confirm the request is valid, then retry transient failures with backoff. Operators can check server logs for upstream diagnostics. |

With `DISABLE_API_SEARCH=true`, the server returns this 403 response before validation or upstream calls. Self-hosted search is open by default. The `auth` field exists for compatibility. There is no API-key or email login flow.

```json
{
  "error": "API search is disabled on the public instance.",
  "auth": "api-key"
}
```

## Inspect service budgets

```bash
curl -sS 'https://idonthavespotify.sjdonado.com/api/status'
```

`GET /api/status` returns an ISO timestamp in `timestamp`, a `serviceGuards` object keyed by initialized service, and the legacy field `gate.enabled` set to false. The flag describes the retired email gate. It cannot tell you whether API search is enabled.

Each guard reports `callsUsed`, `callsMax`, seconds until reset in `windowResetsIn`, `failures` and `circuitOpen`. These counters belong to the responding process or Worker isolate. A successful status request does not test each provider.
