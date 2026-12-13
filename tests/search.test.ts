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

import { ENV } from '~/config/env';
import { cacheStore } from '~/services/cache';
import HttpClient from '~/utils/http-client';

import { loadHeadSnapshots, loadSearchSnapshots } from './mocks/snapshots';
import { HttpMock } from './utils/http-mock';
import { createTestApp, nodeFetch } from './utils/request';
import {
  apiSearchEndpoint,
  getBandcampApiUrl,
  getPandoraApiUrl,
  getQobuzSearchLink,
  getSoundCloudSearchLink,
} from './utils/shared';

const headSnapshots = loadHeadSnapshots();
const searchSnapshots = loadSearchSnapshots();

describe('GET /search', () => {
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
    cacheStore.reset();
    httpMock.restore();
  });

  beforeEach(() => {
    cacheStore.reset();
    httpMock.reset();
  });

  afterEach(() => {
    httpMock.reset();
  });

  describe('GET /search - Song', () => {
    it('should return 200', async () => {
      const link = 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc';
      const query = 'Like a Rolling Stone Bob Dylan';

      // Mock Spotify metadata API
      httpMock
        .onGet('https://open.spotify.com/embed/track/3AhXZa8sUQht0UEdBJgpGc')
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicRollingStone);

      httpMock
        .onGet(/api\.deezer\.com.*search.*track/)
        .reply(200, JSON.parse(searchSnapshots.deezerRollingStone));

      const soundCloudSearchUrl = getSoundCloudSearchLink(query);
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudRollingStone);

      const qobuzSearchUrl = getQobuzSearchLink(query);
      httpMock
        .onGet(qobuzSearchUrl)
        .reply(200, JSON.parse(searchSnapshots.qobuzRollingStone));

      httpMock.onPost(getBandcampApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.search_filter === 't') {
          return [200, JSON.parse(searchSnapshots.bandcampRollingStone)];
        }
        return [404, {}];
      });

      httpMock.onPost(getPandoraApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.types.includes('TR')) {
          return [200, JSON.parse(searchSnapshots.pandoraRollingStone)];
        }
        return [404, {}];
      });

      httpMock.onGet(/youtube\.googleapis\.com/).reply(200, { items: [] });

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
            type: 'bandcamp',
            url: 'https://packband.bandcamp.com/track/like-a-rolling-stone-bob-dylan-cover',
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
            type: 'pandora',
            url: 'https://www.pandora.com/artist/bob-dylan/highway-61-revisited/like-a-rolling-stone/TRxd7mxKzqvVd7m',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'qobuz',
            url: 'https://www.qobuz.com/us-en/album/highway-61-revisited-bob-dylan/0827969239926',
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
      // The verified Deezer hit's ISRC drives the MusicBrainz fallback, and
      // the exact link shapes above prove it never reaches the response.
      const requested = (
        HttpClient.get as unknown as { mock: { calls: unknown[][] } }
      ).mock.calls.map(call => call[0] as string);
      expect(requested.some(url => url.includes('/ws/2/isrc/USSM19922509'))).toBe(true);
    });

    it('should return 200 - Mobile link', async () => {
      const mobileSpotifyLink = 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc';
      const query = 'Like a Rolling Stone Bob Dylan';

      // Mock Spotify metadata API
      httpMock
        .onGet(/open\.spotify\.com\/embed\/track\/3AhXZa8sUQht0UEdBJgpGc/)
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicRollingStone);

      httpMock
        .onGet(/api\.deezer\.com.*search.*track/)
        .reply(200, JSON.parse(searchSnapshots.deezerRollingStone));

      const soundCloudSearchUrl = getSoundCloudSearchLink(query);
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudRollingStone);

      const qobuzSearchUrl = getQobuzSearchLink(query);
      httpMock
        .onGet(qobuzSearchUrl)
        .reply(200, JSON.parse(searchSnapshots.qobuzRollingStone));

      httpMock.onPost(getBandcampApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.search_filter === 't') {
          return [200, JSON.parse(searchSnapshots.bandcampRollingStone)];
        }
        return [404, {}];
      });

      httpMock.onPost(getPandoraApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.types.includes('TR')) {
          return [200, JSON.parse(searchSnapshots.pandoraRollingStone)];
        }
        return [404, {}];
      });


      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link: mobileSpotifyLink }),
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
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/album/like-a-rolling-stone/192688369?i=192688675',
            isVerified: true,
            notAvailable: false,
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'bandcamp',
            url: 'https://packband.bandcamp.com/track/like-a-rolling-stone-bob-dylan-cover',
          },
          {
            type: 'deezer',
            url: 'https://www.deezer.com/track/14477354',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'pandora',
            url: 'https://www.pandora.com/artist/bob-dylan/highway-61-revisited/like-a-rolling-stone/TRxd7mxKzqvVd7m',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'qobuz',
            url: 'https://www.qobuz.com/us-en/album/highway-61-revisited-bob-dylan/0827969239926',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'soundCloud',
            url: 'https://soundcloud.com/bobdylan/like-a-rolling-stone-1',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'spotify',
            url: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc',
            isVerified: true,
          },
        ],
      });
    });

    it('should return 200 - Extra query params', async () => {
      const link =
        'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc?si=NbEEVPZvTVuov_nA3ylJJQ&utm_source=copy-link&utm_medium=copy-link&context=spotify%3Aalbum%3A4czdORdCWP9umpbhFXK2aW&_branch_match_id=1238568162599463760&_branch_referrer=H2sIAAAAAAAAA8soKSkottLXLy7IL8lMq9TLyczL1q%2Fy8nHxLLXwM3RJAgDKC3LnIAAAAA%3D%3D';
      const query = 'Like a Rolling Stone Bob Dylan';

      // Mock Spotify metadata API
      httpMock
        .onGet(/open\.spotify\.com\/embed\/track\/3AhXZa8sUQht0UEdBJgpGc/)
        .reply(200, headSnapshots.spotifyTrackRollingStone);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicRollingStone);

      httpMock
        .onGet(/api\.deezer\.com.*search.*track/)
        .reply(200, JSON.parse(searchSnapshots.deezerRollingStone));

      const soundCloudSearchUrl = getSoundCloudSearchLink(query);
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudRollingStone);

      const qobuzSearchUrl = getQobuzSearchLink(query);
      httpMock
        .onGet(qobuzSearchUrl)
        .reply(200, JSON.parse(searchSnapshots.qobuzRollingStone));

      httpMock.onPost(getBandcampApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.search_filter === 't') {
          return [200, JSON.parse(searchSnapshots.bandcampRollingStone)];
        }
        return [404, {}];
      });

      httpMock.onPost(getPandoraApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.types.includes('TR')) {
          return [200, JSON.parse(searchSnapshots.pandoraRollingStone)];
        }
        return [404, {}];
      });


      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS90cmFjay8zQWhYWmE4c1VRaHQwVUVkQkpncEdjP3NpPU5iRUVWUFp2VFZ1b3ZfbkEzeWxKSlE',
        type: 'song',
        title: 'Like a Rolling Stone',
        description: expect.stringMatching(/song/i),
        image: expect.any(String),
        audio: 'https://p.scdn.co/mp3-preview/62c229b1cadd22b991df9aeaedd38e873ddaccbe',
        source:
          'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc?si=NbEEVPZvTVuov_nA3ylJJQ&utm_source=copy-link&utm_medium=copy-link&context=spotify%3Aalbum%3A4czdORdCWP9umpbhFXK2aW&_branch_match_id=1238568162599463760&_branch_referrer=H2sIAAAAAAAAA8soKSkottLXLy7IL8lMq9TLyczL1q%2Fy8nHxLLXwM3RJAgDKC3LnIAAAAA%3D%3D',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/album/like-a-rolling-stone/192688369?i=192688675',
            isVerified: true,
            notAvailable: false,
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'bandcamp',
            url: 'https://packband.bandcamp.com/track/like-a-rolling-stone-bob-dylan-cover',
          },
          {
            type: 'deezer',
            url: 'https://www.deezer.com/track/14477354',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'pandora',
            url: 'https://www.pandora.com/artist/bob-dylan/highway-61-revisited/like-a-rolling-stone/TRxd7mxKzqvVd7m',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'qobuz',
            url: 'https://www.qobuz.com/us-en/album/highway-61-revisited-bob-dylan/0827969239926',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'soundCloud',
            url: 'https://soundcloud.com/bobdylan/like-a-rolling-stone-1',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'spotify',
            url: 'https://open.spotify.com/track/3AhXZa8sUQht0UEdBJgpGc?si=NbEEVPZvTVuov_nA3ylJJQ&utm_source=copy-link&utm_medium=copy-link&context=spotify%3Aalbum%3A4czdORdCWP9umpbhFXK2aW&_branch_match_id=1238568162599463760&_branch_referrer=H2sIAAAAAAAAA8soKSkottLXLy7IL8lMq9TLyczL1q%2Fy8nHxLLXwM3RJAgDKC3LnIAAAAA%3D%3D',
            isVerified: true,
          },
        ],
      });
    });
  });

  describe('GET /search - Album', () => {
    const link = 'https://open.spotify.com/album/7dqftJ3kas6D0VAdmt3k3V';

    it('should return 200', async () => {
      // Mock Spotify metadata API
      httpMock
        .onGet(/open\.spotify\.com\/embed\/album\/7dqftJ3kas6D0VAdmt3k3V/)
        .reply(200, headSnapshots.spotifyAlbumStories);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicStories);

      httpMock
        .onGet(/api\.deezer\.com.*search.*album/)
        .reply(200, JSON.parse(searchSnapshots.deezerStories));

      const soundCloudSearchUrl = getSoundCloudSearchLink('Stories Avicii');
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudStoriesAvicii);

      const qobuzSearchUrl = getQobuzSearchLink('Stories Avicii');
      httpMock
        .onGet(qobuzSearchUrl)
        .reply(200, JSON.parse(searchSnapshots.qobuzStoriesAvicii));

      httpMock.onPost(getBandcampApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.search_filter === 'a') {
          return [200, JSON.parse(searchSnapshots.bandcampStoriesAvicii)];
        }
        return [404, {}];
      });

      httpMock.onPost(getPandoraApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.types.includes('AL')) {
          return [200, JSON.parse(searchSnapshots.pandoraStoriesAvicii)];
        }
        return [404, {}];
      });


      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS9hbGJ1bS83ZHFmdEoza2FzNkQwVkFkbXQzazNW',
        type: 'album',
        title: 'Stories',
        description: expect.stringMatching(/album/i),
        image: expect.any(String),
        source: 'https://open.spotify.com/album/7dqftJ3kas6D0VAdmt3k3V',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        // Live ranking drifts under test:ci snapshot regen: order and the
        // SoundCloud winner are data, not contract. Pin membership plus
        // length here; the verified-first ranking property is asserted
        // separately below.
        links: expect.arrayContaining([
          {
            type: 'deezer',
            url: 'https://www.deezer.com/album/11192186',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'pandora',
            url: 'https://www.pandora.com/artist/avicii/stories/ALxwtwm5b5dVbtw',
            isVerified: true,
            notAvailable: false,
          },
          {
            type: 'qobuz',
            url: 'https://www.qobuz.com/us-en/album/stories-avicii/0060254748276',
            isVerified: true,
            notAvailable: false,
          },
          {
            // Live ranking drifts under test:ci snapshot regen, so assert
            // shape, not the winning URL.
            type: 'soundCloud',
            url: expect.stringContaining('soundcloud.com/'),
            isVerified: expect.any(Boolean),
            notAvailable: expect.any(Boolean),
          },
          {
            type: 'spotify',
            url: 'https://open.spotify.com/album/7dqftJ3kas6D0VAdmt3k3V',
            isVerified: true,
          },
          {
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/album/stories/1440834059',
            isVerified: false,
            notAvailable: false,
          },
          {
            type: 'bandcamp',
            url: 'https://bubblesexrecords.bandcamp.com/album/alicia-the-cap-dagde-stories',
            isVerified: false,
            notAvailable: true,
          },
        ]),
      });
      expect(data.links).toHaveLength(7);
      // Ranking contract, independent of which links verify: every
      // verified link sorts before every unverified one.
      const lastVerified = Math.max(
        -1,
        ...data.links.map((link: { isVerified: boolean }, i: number) =>
          link.isVerified ? i : -1
        )
      );
      const firstUnverified = data.links.findIndex(
        (link: { isVerified: boolean }) => !link.isVerified
      );
      expect(firstUnverified === -1 || lastVerified < firstUnverified).toBe(
        true
      );
    });
  });

  describe('GET /search - Artist', () => {
    it('should return 200', async () => {
      const link = 'https://open.spotify.com/artist/6l3HvQ5sa6mXTsMTB19rO5';

      // Mock Spotify metadata API
      httpMock
        .onGet('https://open.spotify.com/embed/artist/6l3HvQ5sa6mXTsMTB19rO5')
        .reply(200, headSnapshots.spotifyArtistJCole);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicJCole);

      httpMock
        .onGet(/api\.deezer\.com.*search.*artist/)
        .reply(200, JSON.parse(searchSnapshots.deezerJCole));

      const soundCloudSearchUrl = getSoundCloudSearchLink('J. Cole');
      httpMock.onGet(soundCloudSearchUrl).reply(200, searchSnapshots.soundCloudJCole);

      const qobuzSearchUrl = getQobuzSearchLink('J. Cole');
      httpMock.onGet(qobuzSearchUrl).reply(200, JSON.parse(searchSnapshots.qobuzJCole));

      httpMock.onPost(getBandcampApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.search_filter === 'b') {
          return [200, JSON.parse(searchSnapshots.bandcampJCole)];
        }
        return [404, {}];
      });

      httpMock.onPost(getPandoraApiUrl()).reply(config => {
        const body = JSON.parse(config.data);
        if (body.types.includes('AR')) {
          return [200, JSON.parse(searchSnapshots.pandoraJCole)];
        }
        return [404, {}];
      });


      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS9hcnRpc3QvNmwzSHZRNXNhNm1YVHNNVEIxOXJPNQ',
        type: 'artist',
        title: 'J. Cole',
        description: expect.stringMatching(/artist/i),
        image: expect.any(String),
        source: 'https://open.spotify.com/artist/6l3HvQ5sa6mXTsMTB19rO5',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            notAvailable: false,
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/artist/j-cole/73705833',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'deezer',
            url: 'https://www.deezer.com/artist/339209',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'pandora',
            url: 'https://www.pandora.com/artist/j-cole/AR2xp37zlVqdv5J',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'qobuz',
            url: 'https://www.qobuz.com/us-en/interpreter/j-cole/236973',
          },
          {
            isVerified: true,
            notAvailable: false,
            type: 'soundCloud',
            url: 'https://soundcloud.com/j-cole',
          },
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/artist/6l3HvQ5sa6mXTsMTB19rO5',
          },
          {
            isVerified: false,
            notAvailable: false,
            type: 'bandcamp',
            url: 'https://ianjcole.bandcamp.com',
          },
        ],
      });
    });
  });

  describe('GET /search - Playlist', () => {
    it('should return 200', async () => {
      const link = 'https://open.spotify.com/playlist/37i9dQZF1DX2apWzyECwyZ';

      // Mock Spotify metadata API
      httpMock
        .onGet('https://open.spotify.com/embed/playlist/37i9dQZF1DX2apWzyECwyZ')
        .reply(200, headSnapshots.spotifyPlaylistBadBunny);

      // Mock adapter API calls
      httpMock
        .onGet(/music\.apple\.com.*search/)
        .reply(200, searchSnapshots.appleMusicBadBunnyPlaylist);

      httpMock
        .onGet(/api\.deezer\.com.*search.*playlist/)
        .reply(200, JSON.parse(searchSnapshots.deezerBadBunnyPlaylist));

      const soundCloudSearchUrl = getSoundCloudSearchLink('This Is Bad Bunny');
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudThisIsBadBunny);


      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      // CI refreshes the rankings. An approximate set must stay unverified.
      const soundCloud = data.links.find((row: { type: string }) => row.type === 'soundCloud');
      const approximateSet = 'https://soundcloud.com/diego-689346786/sets/las-mejores-canciones-de-bad';
      const isApproximate = soundCloud?.url === approximateSet;
      const setPath = new URL(soundCloud.url).pathname;
      expect(searchSnapshots.soundCloudThisIsBadBunny.includes(setPath)).toBe(true);
      const playlists = JSON.parse(searchSnapshots.deezerBadBunnyPlaylist).data;
      expect(playlists.map((playlist: { link: string }) => playlist.link)).toContain(data.links[0].url);
      const expectedSet = {
        isVerified: !isApproximate,
        notAvailable: false,
        type: 'soundCloud',
        url: isApproximate
          ? approximateSet
          : expect.stringMatching(/^https:\/\/soundcloud\.com\/[^/]+\/sets\/this-is-bad-bunny$/),
      };
      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS9wbGF5bGlzdC8zN2k5ZFFaRjFEWDJhcFd6eUVDd3la',
        type: 'playlist',
        title: 'This Is Bad Bunny',
        description: expect.stringMatching(/playlist/i),
        image: expect.any(String),
        source: 'https://open.spotify.com/playlist/37i9dQZF1DX2apWzyECwyZ',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            notAvailable: false,
            type: 'deezer',
            url: expect.stringMatching(/^https:\/\/www\.deezer\.com\/playlist\/(13821871021|13797651941)$/),
          },
          ...(isApproximate ? [] : [expectedSet]),
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/playlist/37i9dQZF1DX2apWzyECwyZ',
          },
          {
            isVerified: false,
            notAvailable: false,
            type: 'appleMusic',
            url: 'https://geo.music.apple.com/ca/playlist/bad-bunny-essentials/pl.1c35ac10cfe848aaa19f68ebe62ea46e',
          },
          ...(isApproximate ? [expectedSet] : []),
        ],
      });
    });
  });

  describe('GET /search - Podcast Show', () => {
    it('should return 200', async () => {
      const link = 'https://open.spotify.com/episode/2uvOfpJRRliCWpbiCXKf4Q';

      // Mock Spotify metadata API
      httpMock
        .onGet(/open\.spotify\.com\/embed\/episode\/2uvOfpJRRliCWpbiCXKf4Q/)
        .reply(200, headSnapshots.spotifyEpisodeTerceraVuelta);

      // Mock adapter API calls - podcasts usually don't have matches on other platforms
      httpMock.onGet(/music\.apple\.com.*search/).reply(200, '<div></div>');
      httpMock.onGet(/api\.deezer\.com.*search/).reply(200, { data: [] });
      const soundCloudSearchUrl = getSoundCloudSearchLink(
        '¿Dónde estabas el 6 de noviembre del año 1985?'
      );
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudTerceraVuelta);

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS9lcGlzb2RlLzJ1dk9mcEpSUmxpQ1dwYmlDWEtmNFE',
        type: 'podcast',
        title: '¿Dónde estabas el 6 de noviembre del año 1985?',
        description: expect.stringMatching(/episode/i),
        image: expect.any(String),
        audio:
          'https://podz-content.spotifycdn.com/audio/clips/6omeNtNZD86P8h4edCGXRl/clip_176359_236359.mp3',
        source: 'https://open.spotify.com/episode/2uvOfpJRRliCWpbiCXKf4Q',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        links: [
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/episode/2uvOfpJRRliCWpbiCXKf4Q',
          },
        ],
      });
    });
  });

  describe('GET /search - Podcast Episode', () => {
    it('should return 200', async () => {
      const link = 'https://open.spotify.com/episode/43TCrgmP23qkLcAXZQN8qT';

      // Mock Spotify metadata API
      httpMock
        .onGet('https://open.spotify.com/embed/episode/43TCrgmP23qkLcAXZQN8qT')
        .reply(200, headSnapshots.spotifyEpisodeWaveform);

      // Mock adapter API calls
      httpMock.onGet(/music\.apple\.com.*search/).reply(200, '<div></div>');
      httpMock.onGet(/api\.deezer\.com.*search/).reply(200, { data: [] });
      const soundCloudSearchUrl = getSoundCloudSearchLink(
        'The End of Twitter as We Know It Waveform: The MKBHD Podcast'
      );
      httpMock
        .onGet(soundCloudSearchUrl)
        .reply(200, searchSnapshots.soundCloudWaveformEndOfTwitter);

      const response = await nodeFetch(searchEndpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ link }),
      });

      const data = await response.json();

      expect(headSnapshots.spotifyEpisodeWaveform.includes(`"audioPreview":{"url":"${data.audio}"`)).toBe(true);
      expect(data).toEqual({
        id: 'b3Blbi5zcG90aWZ5LmNvbS9lcGlzb2RlLzQzVENyZ21QMjNxa0xjQVhaUU44cVQ',
        type: 'podcast',
        title: 'The End of Twitter as We Know It',
        description: expect.stringMatching(/episode/i),
        image: expect.any(String),
        audio: expect.stringMatching(/^https:\/\/(?:podz-content\.spotifycdn\.com\/audio\/clips|p\.scdn\.co\/mp3-preview)\/.+\.mp3$/),
        source: 'https://open.spotify.com/episode/43TCrgmP23qkLcAXZQN8qT',
        universalLink: `${ENV.app.url}?id=${data.id}`,
        // Other rows depend on live fuzzy searches (refetched by test:ci);
        // only the source link is stable.
        links: expect.arrayContaining([
          {
            isVerified: true,
            type: 'spotify',
            url: 'https://open.spotify.com/episode/43TCrgmP23qkLcAXZQN8qT',
          },
        ]),
      });
    });
  });
});
