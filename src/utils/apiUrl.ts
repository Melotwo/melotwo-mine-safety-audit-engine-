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

const FETCH_PATCHED_FLAG = '__melotwoApiFetchPatched';

/**
 * When deployed as a static bundle on GitHub Pages with an external Express API
 * configured via VITE_API_BASE_URL, rewrite relative `/api/...` fetch calls automatically.
 */
export function installApiBaseFetchInterceptor(): void {
  if (typeof window === 'undefined' || !API_BASE_URL || typeof window.fetch !== 'function') {
    return;
  }

  // No-op when targeting the current origin
  if (API_BASE_URL === window.location.origin) {
    return;
  }

  // Preserve same-origin Express `/api/*` routes in local/preview hosts when
  // VITE_API_BASE_URL is pointed at the static site URL rather than a dedicated API host.
  const hostname = window.location.hostname || '';
  const isLocalOrPreviewHost =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.run.app');
  if (isLocalOrPreviewHost && API_BASE_URL === SITE_URL) {
    return;
  }

  const originalFetch = window.fetch;
  if ((originalFetch as unknown as Record<string, unknown>)[FETCH_PATCHED_FLAG]) {
    return;
  }

  const boundFetch = originalFetch.bind(window);
  const wrappedFetch: typeof window.fetch = (
    input: RequestInfo | URL,
    init?: RequestInit
  ): Promise<Response> => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return boundFetch(`${API_BASE_URL}${input}`, init);
    }
    if (
      typeof Request !== 'undefined' &&
      input instanceof Request &&
      input.url.startsWith(`${window.location.origin}/api/`)
    ) {
      const relativeApiPath = input.url.slice(window.location.origin.length);
      return boundFetch(new Request(`${API_BASE_URL}${relativeApiPath}`, input), init);
    }
    return boundFetch(input, init);
  };

  Object.defineProperty(wrappedFetch, FETCH_PATCHED_FLAG, { value: true });

  // Safari/WebKit and sandboxed runtimes can expose window.fetch as getter-only or non-writable.
  try {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (descriptor && descriptor.configurable === false && descriptor.writable !== true) {
      return;
    }
    Object.defineProperty(window, 'fetch', {
      value: wrappedFetch,
      writable: true,
      configurable: true,
      enumerable: descriptor ? descriptor.enumerable : true
    });
  } catch (err) {
    console.warn('[MeloTwo] Unable to override readonly window.fetch; using default fetch.', err);
  }
}
