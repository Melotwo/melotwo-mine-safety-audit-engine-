/**
 * Canonical site origin and API base URL helpers for GitHub Pages (melotwo.co.za)
 * and full-stack Express deployments.
 */

const rawSiteUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SITE_URL) ||
  'https://melotwo.co.za';

export const SITE_URL = rawSiteUrl.replace(/\/+$/, '');

const rawApiBaseUrl =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  '';

export const API_BASE_URL = rawApiBaseUrl.replace(/\/+$/, '');

export function getPublicSiteOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return SITE_URL;
}

export function resolveApiUrl(path: string): string {
  if (!API_BASE_URL || !path.startsWith('/api')) {
    return path;
  }
  return `${API_BASE_URL}${path}`;
}

/**
 * When deployed as a static bundle on GitHub Pages with an external Express API
 * configured via VITE_API_BASE_URL, rewrite relative `/api/...` fetch calls automatically.
 */
export function installApiBaseFetchInterceptor(): void {
  if (typeof window === 'undefined' || !API_BASE_URL || typeof window.fetch !== 'function') {
    return;
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${API_BASE_URL}${input}`, init);
    }
    if (input instanceof Request && input.url.startsWith(`${window.location.origin}/api/`)) {
      const relativeApiPath = input.url.slice(window.location.origin.length);
      return originalFetch(new Request(`${API_BASE_URL}${relativeApiPath}`, input), init);
    }
    return originalFetch(input, init);
  };
}
