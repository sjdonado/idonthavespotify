import { describe, expect, test } from 'bun:test';

import { Parser } from '~/config/enum';
import { getSearchParser } from '~/parsers/link';
import { apiRouteSchema } from '~/schemas/api.schema';
import { searchRouteSchema } from '~/schemas/web.schema';
import { generateId } from '~/utils/encoding';

describe('Provider link parsing', () => {
  test.each([
    ['https://youtu.be/0J2QdDbelmY?t=10', Parser.YouTube],
    ['https://music.youtube.com/watch?v=0J2QdDbelmY&feature=share', Parser.YouTube],
    ['https://sample-artist.bandcamp.com/track/sample', Parser.Bandcamp],
    ['https://Sample-Artist.bandcamp.com/track/sample', Parser.Bandcamp],
  ] as const)('accepts %s directly and as a shared link', (link, type) => {
    expect(getSearchParser(link).type).toBe(type);
    expect(getSearchParser(undefined, generateId(link)).type).toBe(type);
  });

  test.each([
    'https://example.test/track/sample',
    'https://example.test/notes/youtu.be/0J2QdDbelmY',
    'https://example/artist.bandcamp.com/track/sample',
  ])('rejects off-provider links through all search entry points: %s', link => {
    const body = { link };
    expect(apiRouteSchema.safeParse({ query: { v: '1' }, body }).success).toBe(false);
    expect(searchRouteSchema.safeParse({ body }).success).toBe(false);
    expect(() => getSearchParser(link)).toThrow('Service id could not be extracted');
    expect(() => getSearchParser(undefined, generateId(link))).toThrow(
      'Service id could not be extracted'
    );
  });

  test.each([
    'http://youtu.be/0J2QdDbelmY',
    'https://youtu.be:8443/0J2QdDbelmY',
  ])('rejects a YouTube link outside the allowed HTTPS origin: %s', link => {
    expect(() => getSearchParser(link)).toThrow('Service id could not be extracted');
  });
});

describe('Apple Music Link Parser', () => {
  test('Should preserve query parameters in source', () => {
    const link = 'https://music.apple.com/de/album/berghain/1848167516?i=1848167528&l=en-GB';
    const result = getSearchParser(link);

    expect(result.type).toBe(Parser.AppleMusic);
    expect(result.id).toBe('1848167516');
    expect(result.source).toBe(link); // Full URL with query params
    expect(result.source).toContain('?i=1848167528');
    expect(result.source).toContain('&l=en-GB');
  });

  test('Should work with album URL without query params', () => {
    const link = 'https://music.apple.com/us/album/1848167516';
    const result = getSearchParser(link);

    expect(result.type).toBe(Parser.AppleMusic);
    expect(result.id).toBe('1848167516');
    expect(result.source).toBe(link);
  });

  test('Should handle geo.music.apple.com URLs (after normalization)', () => {
    const link = 'https://music.apple.com/de/album/berghain/1848167516?i=1848167528';
    const result = getSearchParser(link);

    expect(result.type).toBe(Parser.AppleMusic);
    expect(result.source).toContain('?i=1848167528');
  });

  test('Should extract correct ID from URL with song parameter', () => {
    const link = 'https://music.apple.com/de/album/berghain/1848167516?i=1848167528';
    const result = getSearchParser(link);

    // ID should be the album ID (1848167516), not the song parameter
    expect(result.id).toBe('1848167516');
  });
});
