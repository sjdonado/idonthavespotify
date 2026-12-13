import type { Server } from 'bun';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'bun:test';

import { Adapter, MetadataType } from '~/config/enum';
import { ENV } from '~/config/env';
import { cacheStore } from '~/services/cache';
import { search } from '~/services/search';
import { generateId } from '~/utils/encoding';

import { loadHeadSnapshots, loadSearchSnapshots } from './mocks/snapshots';
import { HttpMock } from './utils/http-mock';
import { createTestApp, nodeFetch } from './utils/request';
import {
  apiSearchEndpoint,
  getAppleMusicSearchLink,
  getDeezerSearchLink,
  getSoundCloudSearchLink,
  getYouTubeSearchLink,
} from './utils/shared';

const headSnapshots = loadHeadSnapshots();
const searchSnapshots = loadSearchSnapshots();

describe('Api router', () => {
  let app: Server<undefined>;
  let searchEndpointUrl: string;

  let httpMock: HttpMock;

  beforeAll(() => {
    app = createTestApp();
    searchEndpointUrl = apiSearchEndpoint(app.url);

    httpMock = new HttpMock();
  });

  afterAll(() => {
    app.stop();
    httpMock.restore();
  });

  beforeEach(() => {
    cacheStore.reset();
    httpMock.reset();
  });

  afterEach(() => {
    httpMock.reset();
  });

  it('keeps upstream response details out of API errors', async () => {
    const link = 'https://artist.bandcamp.com/track/example';
    httpMock.onGet(link).reply(404, 'Upstream diagnostic detail');

    const response = await nodeFetch(searchEndpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ link }),
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: 'Something went wrong, please try again later.',
    });
  });

  describe('GET /search', () => {
    const link = 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc';

    it('should return 200', async () => {
      const query = 'Like a Rolling Stone Bob Dylan';

      httpMock.onGet(getYouTubeSearchLink(query, MetadataType.Song)).reply(404);
      httpMock
        .onGet(getAppleMusicSearchLink(query))
        .reply(200, searchSnapshots.appleMusicRollingStone);
      httpMock
        .onGet(getDeezerSearchLink(query, 'track'))
        .reply(200, JSON.parse(searchSnapshots.deezerRollingStone));
      httpMock
        .onGet(getSoundCloudSearchLink(query))
        .reply(200, searchSnapshots.soundCloudRollingStone);
      httpMock
        .onGet('https://open.spotify.com/embed/track/3AhXZa8sUQht0UEdBJgpGc')
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS90cmFjay8zQWhYWmE4c1VRaHQwVUVkQkpncEdj',
        type: 'song',
        title: 'Like a Rolling Stone',
        description: expect.stringMatching(/song/i),
        image: expect.any(String),
        audio: 'https://p.scdn.co/mp3-preview/62c229b1cadd22b991df9aeaedd38e873ddaccbe',
        source: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            notAvailable: false,
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/album/like-a-rolling-stone/192688369?i=192688675',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'deezer',
            url: 'https://www.deezer.com/track/14477354',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'soundCloud',
            url: 'https://soundcloud.com/bobdylan/like-a-rolling-stone-1',
          },
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
          },
        ],
      });
    });

    it('should return 200 when adapter returns error', async () => {
      const link = 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc';
      const query = 'Like a Rolling Stone Bob Dylan';

      httpMock.onGet(getAppleMusicSearchLink(query)).reply(500);
      httpMock.onGet(getYouTubeSearchLink(query, MetadataType.Song)).reply(500);
      httpMock.onGet(getDeezerSearchLink(query, 'track')).reply(500);
      httpMock.onGet(getSoundCloudSearchLink(query)).reply(500);
      // Mock Spotify metadata API
      httpMock
        .onGet('https://open.spotify.com/embed/track/3AhXZa8sUQht0UEdBJgpGc')
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS90cmFjay8zQWhYWmE4c1VRaHQwVUVkQkpncEdj',
        type: 'song',
        title: 'Like a Rolling Stone',
        description: expect.stringMatching(/song/i),
        image: expect.any(String),
        audio: 'https://p.scdn.co/mp3-preview/62c229b1cadd22b991df9aeaedd38e873ddaccbe',
        source: link,
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
          },
        ],
      });
    });

    it('should return 200 when adapter adapter matches the parser type', async () => {
      httpMock
        .onGet('https://open.spotify.com/embed/track/3AhXZa8sUQht0UEdBJgpGc')
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link, adapters: [Adapter.Spotify] }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS90cmFjay8zQWhYWmE4c1VRaHQwVUVkQkpncEdj',
        type: 'song',
        title: 'Like a Rolling Stone',
        description: expect.stringMatching(/song/i),
        image: expect.any(String),
        audio: 'https://p.scdn.co/mp3-preview/62c229b1cadd22b991df9aeaedd38e873ddaccbe',
        source: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
          },
        ],
      });
    });


    it('keeps the source link on universal-link (?id=) searches', async () => {
      httpMock
        .onGet('https://open.spotify.com/embed/track/3AhXZa8sUQht0UEdBJgpGc')
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      const link = 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc';
      const result = await search({
        searchId: generateId(link),
        adapters: [Adapter.Spotify],
        headless: false,
      });

      expect(result.links).toEqual([{ type: Adapter.Spotify, url: link, isVerified: true }]);
    });
    it('returns a generic 500 when Spotify metadata cannot be parsed', async () => {
      const link = 'https://open.spotify.com/track/2KvHC9z14GSl4YpkNMX384';
      httpMock
        .onGet('https://open.spotify.com/embed/track/2KvHC9z14GSl4YpkNMX384')
        .reply(200, '<script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>');

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({
        error: 'Something went wrong, please try again later.',
      });
    });

    it('should return bad request - invalid link', async () => {
      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link: 'https://open.spotify.com/invalid' }),
      });

      const data = await response.json();

      expect(data).toEqual({
        error: 'Invalid link, please check ALLOWED_LINKS_REGEX',
      });
    });

    it('should return bad request - invalid searchId', async () => {
      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ searchId: 123 }),
      });

      const data = await response.json();

      expect(data).toEqual({
        error: 'Invalid link, field is required',
      });
    });

    it('should return bad request - unknown body param', async () => {
      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ foo: 'bar' }),
      });

      const data = await response.json();

      expect(data).toEqual({
        error: 'Invalid link, field is required',
      });
    });

    it('should return bad request - unsupported API version', async () => {
      const response = await nodeFetch(`${app.url}api/search?v=2`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      expect(data).toEqual({
        error: 'Unsupported API version',
      });
    });

    it('should return bad request - missing API version query param', async () => {
      const response = await nodeFetch(`${app.url}api/search`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();

      expect(data).toEqual({
        error: 'API version required',
      });
    });
  });
});
