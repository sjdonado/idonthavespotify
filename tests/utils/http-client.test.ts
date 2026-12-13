import { describe, expect, it, mock } from 'bun:test';

import { isBandcampUrl, isYouTubeUrl } from '~/config/provider-urls';

// Edge-style backend: every fetch TypeError counts as transport (retryable).
const requests: string[] = [];
const replies: Response[] = [];
mock.module('~/http-backend', () => ({
  createHttpBackend: () => ({
    request: async (url: string, init: RequestInit) => {
      requests.push(url);
      expect(init.redirect).toBe('manual');
      const reply = replies.shift();
      if (!reply) throw new Error('Unexpected request');
      return reply;
    },
    resolveRedirect: async (url: string) => url,
    isTransportError: (error: unknown) => error instanceof TypeError,
  }),
}));

const { default: HttpClient } = await import('~/utils/http-client');

describe('HttpClient', () => {
  it('fails a malformed URL without reaching the backend or retrying', async () => {
    await expect(
      HttpClient.get('undefined/api.php?q=x', { retries: 2 })
    ).rejects.toBeInstanceOf(TypeError);
    expect(requests).toEqual([]);
  });

  it('rejects a destination outside the provider allowlist before requesting it', async () => {
    requests.length = 0;
    await expect(
      HttpClient.get('https://example.test/', { urlPolicy: isBandcampUrl })
    ).rejects.toThrow('outside the provider allowlist');
    expect(requests).toEqual([]);
  });

  it('follows a provider redirect and blocks a later off-provider hop', async () => {
    requests.length = 0;
    const start = 'https://artist.bandcamp.com/track/old';
    const renamed = 'https://artist.bandcamp.com/track/new';
    replies.push(Response.redirect(renamed), Response.redirect('https://example.test/'));

    await expect(HttpClient.get(start, { urlPolicy: isBandcampUrl })).rejects.toThrow(
      'outside the provider allowlist'
    );
    expect(requests).toEqual([start, renamed]);
  });

  it('resolves a YouTube short link with one allowed redirect', async () => {
    requests.length = 0;
    const start = 'https://youtu.be/0J2QdDbelmY';
    const watch = 'https://www.youtube.com/watch?v=0J2QdDbelmY';
    replies.push(Response.redirect(watch), new Response(''));

    await expect(HttpClient.resolveRedirect(start, 1, isYouTubeUrl)).resolves.toBe(watch);
    expect(requests).toEqual([start, watch]);
  });
});
