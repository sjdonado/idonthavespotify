import { BANDCAMP_HOSTNAME_REGEX } from './constants';

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'music.youtube.com', 'youtu.be']);

function isStandardHttps(url: URL) {
  return url.protocol === 'https:' && !url.username && !url.password && !url.port;
}

export function isYouTubeUrl(url: URL) {
  return isStandardHttps(url) && YOUTUBE_HOSTS.has(url.hostname);
}

export function isBandcampUrl(url: URL) {
  return isStandardHttps(url) && BANDCAMP_HOSTNAME_REGEX.test(url.hostname);
}
