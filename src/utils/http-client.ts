import { DEFAULT_TIMEOUT } from '~/config/constants';
import { createHttpBackend } from '~/http-backend';
import { logger } from '~/utils/logger';

export type UrlPolicy = (url: URL) => boolean;

type HttpClientOptions = {
  payload?: unknown;
  headers?: Record<string, string>;
  timeout?: number;
  retries?: number;
  urlPolicy?: UrlPolicy;
};

export class HttpClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public statusText: string,
    public url: string,
    public retryAfter?: string,
    public body?: string
  ) {
    super(message);
    this.name = 'HttpClientError';
  }
}

const backend = createHttpBackend();
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

async function requestWithUrlPolicy(
  url: string,
  init: Parameters<typeof backend.request>[1],
  urlPolicy: UrlPolicy,
  maxRedirects = 10
) {
  let destination = new URL(url);
  for (let redirects = 0; ; redirects++) {
    if (!urlPolicy(destination)) throw new Error('Upstream URL is outside the provider allowlist');

    const response = await backend.request(destination.href, { ...init, redirect: 'manual' });
    const location = response.headers.get('location');
    if (!location || !REDIRECT_STATUSES.has(response.status)) {
      return { response, url: destination.href };
    }

    await response.body?.cancel().catch(() => undefined);
    if (redirects >= maxRedirects) throw new Error('Too many upstream redirects');
    destination = new URL(location, destination);
  }
}

function isRetryable(error: unknown, status?: number): boolean {
  if (status === 429) return true;
  if (status && status >= 500) return true;
  if (backend.isTransportError(error)) return true;
  return false;
}

function getRetryDelay(attempt: number, retryAfter?: string | null): number {
  if (retryAfter) {
    return (parseInt(retryAfter, 10) + 1) * 1000;
  }
  return attempt * 1000;
}

const SNIPPET_MAX_BYTES = 2048;
const SNIPPET_MAX_CHARS = 500;

async function readSnippet(response: {
  readonly body: ReadableStream<Uint8Array> | null;
  text(): Promise<string>;
}): Promise<string | undefined> {
  try {
    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      return text.length > SNIPPET_MAX_CHARS
        ? `${text.slice(0, SNIPPET_MAX_CHARS)}…`
        : text || undefined;
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.length, SNIPPET_MAX_BYTES - total);
      chunks.push(value.subarray(0, take));
      total += take;
      if (total >= SNIPPET_MAX_BYTES) break;
    }
    await reader.cancel().catch(() => undefined);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    const text = new TextDecoder().decode(merged);
    return text.length > SNIPPET_MAX_CHARS
      ? `${text.slice(0, SNIPPET_MAX_CHARS)}…`
      : text || undefined;
  } catch {
    return undefined;
  }
}

async function withRetry<T>(
  fn: () => Promise<T>,
  retries: number
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const status = error instanceof HttpClientError ? error.status : undefined;
      if (attempt < retries && isRetryable(error, status)) {
        const retryAfter =
          error instanceof HttpClientError ? error.retryAfter : undefined;
        const delay = getRetryDelay(attempt + 1, retryAfter);
        logger.debug(
          `[HttpClient] Retry ${attempt + 1}/${retries} after ${delay}ms`
        );
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function serializeBody(payload: unknown): string | URLSearchParams | undefined {
  if (payload === undefined || payload === null) return undefined;
  if (typeof payload === 'string') return payload;
  if (payload instanceof URLSearchParams) return payload;
  return JSON.stringify(payload);
}

export default class HttpClient {
  static async get<T>(url: string, options?: HttpClientOptions) {
    logger.debug(`[HttpClient] GET - ${url}`);
    return HttpClient.request<T>('GET', url, options);
  }

  static async post<T>(url: string, payload: unknown, options: HttpClientOptions = {}) {
    logger.debug(`[HttpClient] POST - ${url}`);
    return HttpClient.request<T>('POST', url, { ...options, payload });
  }

  static async resolveRedirect(url: string, maxRedirects = 10, urlPolicy?: UrlPolicy): Promise<string> {
    logger.debug(`[HttpClient] resolveRedirect - ${url}`);
    if (!urlPolicy) return backend.resolveRedirect(url, maxRedirects);

    const result = await requestWithUrlPolicy(
      url,
      { method: 'GET', timeout: DEFAULT_TIMEOUT, signal: AbortSignal.timeout(DEFAULT_TIMEOUT) },
      urlPolicy,
      maxRedirects
    );
    await result.response.body?.cancel().catch(() => undefined);
    return result.url;
  }

  private static async request<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    options?: HttpClientOptions
  ): Promise<T> {
    const timeout = options?.timeout ?? DEFAULT_TIMEOUT;
    const retries = options?.retries ?? 2;
    // A malformed URL (e.g. an unset base URL env var) is a config error:
    // fail now, not after retries the fetch backend would treat as transport.
    new URL(url);

    return withRetry(async () => {
      const init: Parameters<typeof backend.request>[1] = {
        method,
        headers: options?.headers,
        body: method !== 'GET' ? serializeBody(options?.payload) : undefined,
        timeout,
        signal: AbortSignal.timeout(timeout),
      };
      const response = options?.urlPolicy
        ? (await requestWithUrlPolicy(url, init, options.urlPolicy)).response
        : await backend.request(url, init);

      if (![200, 201, 204].includes(response.status)) {
        const retryAfter = response.headers.get('retry-after') ?? undefined;
        // Capture a bounded upstream body snippet: without it an edge 400
        // is undebuggable (this exact blindness cost a Tidal debug round).
        // Bounded reader, never a full buffered read: a hostile error body
        // must not reach memory no matter what headers it declares.
        const snippet = await readSnippet(response);
        throw new HttpClientError(
          `Unexpected status code: ${response.status}${snippet ? ` body: ${snippet}` : ''}`,
          response.status,
          response.statusText,
          url,
          retryAfter,
          snippet
        );
      }

      const contentType = response.headers.get('content-type') ?? '';
      let data: unknown;
      if (contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      return data as T;
    }, retries);
  }
}
