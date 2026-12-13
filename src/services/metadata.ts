import HttpClient, { type UrlPolicy } from '~/utils/http-client';
import { logger } from '~/utils/logger';

export const defaultHeaders = {};

export async function fetchMetadata(
  link: string,
  headers: Record<string, string> = {},
  urlPolicy?: UrlPolicy
) {
  const url = link;
  const html = await HttpClient.get<string>(url, {
    ...defaultHeaders,
    headers,
    urlPolicy,
  });

  logger.info(`[${fetchMetadata.name}] parse metadata: ${url}`);

  return html;
}
