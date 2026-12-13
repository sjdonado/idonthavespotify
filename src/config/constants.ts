/* eslint-disable no-useless-escape */
export const SPOTIFY_LINK_REGEX =
  /^https:\/\/(open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(track|album|playlist|artist|episode|show)|spotify\.link)\/(\w{11,24})(?:[\?#].*)?$/;

export const SPOTIFY_LINK_MOBILE_REGEX = /^https:\/\/spotify\.link\/(\w+)/;
export const SPOTIFY_LINK_DESKTOP_REGEX =
  /(https:\/\/open\.spotify\.com\/(track|album|playlist|artist|episode|show)\/(\w+))/;

export const YOUTUBE_LINK_REGEX =
  /^https:\/\/(?:(?:www\.|music\.)?youtube\.com|youtu\.be)\/(?:watch\?v=|embed\/|v\/|shorts\/|playlist\?list=|channel\/)?([^&\s]{11,})(?:&\S*)?$/;

export const APPLE_MUSIC_LINK_REGEX =
  /^https:\/\/(?:geo\.)?music\.apple\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:album|playlist|station|artist|music-video|video-playlist|show|song)\/([^/?]+)(?:\/([^/?]+))?(?:\?.*)?$/;

export const DEEZER_LINK_REGEX =
  /^https:\/\/www\.deezer\.com\/(?:[a-z]{2}\/)?(?:track|album|playlist|artist|episode|show)\/(\d+)/;

export const SOUNDCLOUD_LINK_REGEX =
  /^(?:https:\/\/soundcloud\.com\/([\w-]+)\/([\w-]+)(?:\/sets\/([\w-]+))?(?:[\?#].*)?|https:\/\/on\.soundcloud\.com\/([\w-]{8,}))$/;

export const TIDAL_LINK_REGEX =
  /^https:\/\/tidal\.com\/browse\/(track|artist|album|mix|video)\/([\w-]+)(?:\/[\w-]+)?(?:[\?#].*)?$/;

export const GOOGLE_LINK_REGEX =
  /^https:\/\/(?:www\.google\.com\/gasearch(?:[\?#].+)?|share\.google\/(.+))$/;

export const QOBUZ_LINK_REGEX =
  /^https:\/\/(open|play|www)\.qobuz\.com\/(\w{2}-\w{2}\/)?(artist|album|interpreter|track)\/([\w-]+\/)?(\w+)$/;

const BANDCAMP_ARTIST_LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?';
export const BANDCAMP_HOSTNAME_REGEX = new RegExp(`^${BANDCAMP_ARTIST_LABEL}\\.bandcamp\\.com$`);
export const BANDCAMP_LINK_REGEX = new RegExp(
  `^https://(${BANDCAMP_ARTIST_LABEL})\\.bandcamp\\.com/(album|track)?/?([^/?]+)?/?$`
);

export const PANDORA_LINK_REGEX =
  /^https:\/\/(?:www\.)?pandora\.com\/(playlist|podcast|artist)\/(?:[^/]+\/)?([^/]+\/)?(?:[^/]+\/)?((?:AL|AR|TR|PC|PE).+)\/?$/;

export const JIOSAAVN_LINK_REGEX =
  /^https:\/\/(?:www\.)?jiosaavn\.com\/(song|album|artist|featured|playlist)\/([^/?#]+)\/([^/?#]+)\/?(?:[?#].*)?$/;

export const APPLE_PODCASTS_LINK_REGEX =
  /^https:\/\/podcasts\.apple\.com\/(?:[a-z]{2}\/)?podcast(?:\/[^/?#]+)?\/id(\d+)\/?((?:[?#].*)?)$/;

export const ALLOWED_LINKS_REGEX = `${SPOTIFY_LINK_REGEX.source}|${YOUTUBE_LINK_REGEX.source}|${APPLE_MUSIC_LINK_REGEX.source}|${DEEZER_LINK_REGEX.source}|${SOUNDCLOUD_LINK_REGEX.source}|${TIDAL_LINK_REGEX.source}|${QOBUZ_LINK_REGEX.source}|${BANDCAMP_LINK_REGEX.source}|${PANDORA_LINK_REGEX.source}|${JIOSAAVN_LINK_REGEX.source}|${APPLE_PODCASTS_LINK_REGEX.source}|${GOOGLE_LINK_REGEX.source}`;

export const ADAPTERS_QUERY_LIMIT = 4;
export const RESPONSE_COMPARE_MIN_SCORE = 0.7;
export const RESPONSE_COMPARE_MIN_INCLUSION_SCORE = 0.3;

export const DEFAULT_TIMEOUT = 3000;

// Official Invidious redirector: the visitor picks a live instance there, so
// no instance list lives here to go stale.
export const INVIDIOUS_REDIRECT_URL = 'https://redirect.invidious.io';
