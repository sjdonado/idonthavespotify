import {
  APPLE_MUSIC_LINK_REGEX,
  APPLE_PODCASTS_LINK_REGEX,
  BANDCAMP_LINK_REGEX,
  DEEZER_LINK_REGEX,
  GOOGLE_LINK_REGEX,
  JIOSAAVN_LINK_REGEX,
  PANDORA_LINK_REGEX,
  QOBUZ_LINK_REGEX,
  SOUNDCLOUD_LINK_REGEX,
  SPOTIFY_LINK_REGEX,
  TIDAL_LINK_REGEX,
  YOUTUBE_LINK_REGEX,
} from '~/config/constants';
import { Parser } from '~/config/enum';
import { isBandcampUrl, isYouTubeUrl } from '~/config/provider-urls';
import { getSourceFromId } from '~/utils/encoding';
import { logger } from '~/utils/logger';

export type SearchParser = {
  id: string;
  type: Parser;
  source: string;
};

export const getSearchParser = (link?: string, searchId?: string) => {
  const decodedSource = searchId ? getSourceFromId(searchId) : undefined;

  let source = link;

  if (searchId && decodedSource) {
    logger.info(
      `[${getSearchParser.name}] (${searchId}) source decoded: ${decodedSource}`
    );
    source = decodedSource;
  }

  if (!source) {
    throw new Error('Source not found');
  }

  const sourceUrl = new URL(source);
  let id, type;

  const spotifyId = source.match(SPOTIFY_LINK_REGEX)?.[3];
  if (spotifyId) {
    id = spotifyId;
    type = Parser.Spotify;
  }

  const youtubeId = isYouTubeUrl(sourceUrl) && source.match(YOUTUBE_LINK_REGEX)?.[1];
  if (youtubeId) {
    id = youtubeId;
    type = Parser.YouTube;
  }

  const appleMusicMatch = source.match(APPLE_MUSIC_LINK_REGEX);
  const appleMusicId = appleMusicMatch
    ? appleMusicMatch[3] || appleMusicMatch[2] || appleMusicMatch[1]
    : null;
  if (appleMusicId) {
    id = appleMusicId;
    type = Parser.AppleMusic;
  }

  const deezerId = source.match(DEEZER_LINK_REGEX)?.[1];
  if (deezerId) {
    id = deezerId;
    type = Parser.Deezer;
  }

  const soundCloudMatch = source.match(SOUNDCLOUD_LINK_REGEX);
  const soundCloudId = soundCloudMatch
    ? soundCloudMatch[3] || soundCloudMatch[2] || soundCloudMatch[4]
    : null;
  if (soundCloudId) {
    id = soundCloudId;
    type = Parser.SoundCloud;
  }

  const tidalId = source.match(TIDAL_LINK_REGEX)?.[2];
  if (tidalId) {
    id = tidalId;
    type = Parser.Tidal;
  }

  const qobuzId = source.match(QOBUZ_LINK_REGEX)?.[5];
  if (qobuzId) {
    id = qobuzId;
    type = Parser.Qobuz;
  }

  const bandcampId = isBandcampUrl(sourceUrl) && source.match(BANDCAMP_LINK_REGEX)?.[1];
  if (bandcampId) {
    id = bandcampId;
    type = Parser.Bandcamp;
  }

  const pandoraId = source.match(PANDORA_LINK_REGEX)?.[3];
  if (pandoraId) {
    id = pandoraId;
    type = Parser.Pandora;
  }

  const jiosaavnId = source.match(JIOSAAVN_LINK_REGEX)?.[3];
  if (jiosaavnId) {
    id = jiosaavnId;
    type = Parser.Jiosaavn;
  }

  const applePodcastsMatch = source.match(APPLE_PODCASTS_LINK_REGEX);
  if (applePodcastsMatch) {
    // Episode links carry the episode id in ?i=; show links resolve by
    // the collection id. The parser re-reads the full source anyway.
    id = applePodcastsMatch[2].match(/[?&]i=(\d+)/)?.[1] ?? applePodcastsMatch[1];
    type = Parser.ApplePodcasts;
  }

  const googleMatch = source.match(GOOGLE_LINK_REGEX);
  if (googleMatch) {
    // For gasearch URLs, capture group [1] is undefined, so use the full path
    // For share.google URLs, capture group [1] contains the share ID
    id = googleMatch[1] || source;
    type = Parser.Google;
  }

  if (!id || !type) {
    throw new Error('Service id could not be extracted from source.');
  }

  const searchParser = {
    id,
    type,
    // For Apple Music, preserve query parameters (especially the 'i' parameter for songs)
    source,
  } as SearchParser;

  return searchParser;
};
