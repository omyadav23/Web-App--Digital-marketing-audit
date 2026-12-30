import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import ipaddr from 'ipaddr.js';
import { BRAND } from '../../src/shared/brand.ts';
import type { RedirectHop } from '../../src/shared/types.ts';

export type SafeFetchErrorCode =
  | 'malformed_url'
  | 'blocked_network'
  | 'too_many_redirects'
  | 'timeout'
  | 'too_large'
  | 'unsupported_type'
  | 'network_error'
  | 'aborted';

export class SafeFetchError extends Error {
  code: SafeFetchErrorCode;
  redirectChain: RedirectHop[];

  constructor(code: SafeFetchErrorCode, message: string, redirectChain: RedirectHop[] = []) {
    super(message);
    this.name = 'SafeFetchError';
    this.code = code;
    this.redirectChain = redirectChain;
  }
}

export interface SafeFetchOptions {
  method?: 'GET' | 'HEAD';
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  allowedContentTypes?: string[]; // e.g., ['text/html', 'application/xhtml+xml']
  signal?: AbortSignal;
  // Injectable DNS resolver solely for unit testing controlled fixtures safely
  resolveHost?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export interface SafeFetchResponse {
  requestedUrl: string;
  finalUrl: string;
  statusCode: number;
  headers: Record<string, string>;
  contentType: string;
  body: string;
  byteLength: number;
  redirectChain: RedirectHop[];
  durationMs: number;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
]);

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_REDIRECTS = 5;
const DEFAULT_MAX_BYTES = 2_500_000; // 2.5 MB

/**
 * Checks whether an IPv4 or IPv6 address string is strictly public (unicast).
 * Blocks loopback, private, link-local, unique-local, multicast, CGNAT, reserved,
 * unspecified, broadcast, documentation, and IPv4-mapped IPv6 targeting private ranges.
 */
export function isPublicIpAddress(ip: string): boolean {
  const cleaned = ip.trim().replace(/^\[|\]$/g, '');
  if (!net.isIP(cleaned)) return false;

  try {
    let parsed = ipaddr.parse(cleaned);
    if (parsed.kind() === 'ipv6') {
      const v6 = parsed as ipaddr.IPv6;
      if (v6.isIPv4MappedAddress()) {
        parsed = v6.toIPv4Address();
      } else {
        // Explicit check for 6to4, teredo, NAT64 well-known prefixes that could embed private IPv4
        const range = v6.range();
        if (range !== 'unicast') return false;
        const firstHextet = v6.parts[0];
        if (firstHextet === 0x2002 || firstHextet === 0x2001 || firstHextet === 0x0064) {
          // Conservative block for 6to4 (2002::/16), Teredo/doc (2001::/16 often special), NAT64 (64:ff9b::/96)
          if (firstHextet === 0x2002 || (firstHextet === 0x0064 && v6.parts[1] === 0xff9b)) {
            return false;
          }
          if (firstHextet === 0x2001 && (v6.parts[1] === 0x0000 || v6.parts[1] === 0x0db8)) {
            return false;
          }
        }
        return true;
      }
    }

    const v4 = parsed as ipaddr.IPv4;
    const range = v4.range();
    // Only allow strictly global unicast IPv4
    if (range !== 'unicast') return false;

    // Extra safety checks for 0.0.0.0/8, 100.64.0.0/10, 198.18.0.0/15, 240.0.0.0/4
    const [a, b] = v4.octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;

    return true;
  } catch {
    return false;
  }
}

/**
 * Normalizes a user-submitted website input:
 * - Adds https:// when scheme is missing
 * - Preserves submitted page path and non-fragment query parameters
 * - Strips #fragment
 * - Rejects malformed inputs, unsupported schemes, embedded credentials, non-standard ports
 */
export function normalizeInputUrl(rawInput: string): URL {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new SafeFetchError('malformed_url', 'Please enter a website URL such as example.com.');
  }
  if (trimmed.length > 2048) {
    throw new SafeFetchError('malformed_url', 'That URL is too long to audit (maximum 2,048 characters).');
  }
  if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new SafeFetchError('malformed_url', 'The URL contains invalid spaces or control characters.');
  }

  let candidate = trimmed;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    // Scheme already provided
  } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    // Looks like javascript:, data:, mailto:, ftp:, file:, etc.
    const scheme = candidate.split(':')[0].toLowerCase();
    throw new SafeFetchError(
      'malformed_url',
      `Unsupported URL scheme "${scheme}:". Only HTTP and HTTPS websites can be audited.`
    );
  } else {
    candidate = `https://${candidate}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new SafeFetchError(
      'malformed_url',
      'That does not look like a valid website URL. Try entering a domain such as example.com.'
    );
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SafeFetchError(
      'malformed_url',
      `Unsupported URL scheme "${url.protocol}". Only HTTP and HTTPS websites can be audited.`
    );
  }

  if (url.username || url.password) {
    throw new SafeFetchError(
      'blocked_network',
      'URLs containing embedded usernames or passwords are not permitted.'
    );
  }

  // Standard ports only
  if (url.port) {
    const isStandardHttp = url.protocol === 'http:' && url.port === '80';
    const isStandardHttps = url.protocol === 'https:' && url.port === '443';
    if (!isStandardHttp && !isStandardHttps) {
      throw new SafeFetchError(
        'blocked_network',
        `Custom port :${url.port} is not allowed. Only standard ports (80 and 443) can be audited.`
      );
    }
    url.port = '';
  }

  const host = url.hostname.toLowerCase();
  if (!host || host.startsWith('.') || host.endsWith('..')) {
    throw new SafeFetchError('malformed_url', 'The website hostname is invalid.');
  }

  // Must contain a dot unless it's a literal IP (which will then be checked by isPublicIpAddress)
  if (!net.isIP(host.replace(/^\[|\]$/g, '')) && !host.includes('.')) {
    throw new SafeFetchError(
      'malformed_url',
      'Please enter a full public domain name such as example.com.'
    );
  }

  url.hash = '';
  validateHostnamePolicy(host);
  return url;
}

export function validateHostnamePolicy(hostname: string): void {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa')
  ) {
    throw new SafeFetchError(
      'blocked_network',
      'Local, internal, or metadata network addresses cannot be audited for safety reasons.'
    );
  }

  if (net.isIP(host)) {
    if (!isPublicIpAddress(host)) {
      throw new SafeFetchError(
        'blocked_network',
        'Private, loopback, link-local, and reserved IP addresses cannot be audited.'
      );
    }
  }
}

async function resolveAndVerifyPublicAddress(
  hostname: string,
  customResolver?: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<{ address: string; family: number }> {
  const cleanHost = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  validateHostnamePolicy(cleanHost);

  const literalFamily = net.isIP(cleanHost);
  if (literalFamily) {
    if (!isPublicIpAddress(cleanHost)) {
      throw new SafeFetchError(
        'blocked_network',
        'Target IP address is not a public routable address.'
      );
    }
    return { address: cleanHost, family: literalFamily };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = customResolver
      ? await customResolver(cleanHost)
      : await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch (err) {
    throw new SafeFetchError(
      'network_error',
      `Could not resolve DNS for ${cleanHost}. Check that the domain exists and is publicly reachable.`
    );
  }

  if (!records || records.length === 0) {
    throw new SafeFetchError('network_error', `No DNS records were found for ${cleanHost}.`);
  }

  // Every resolved address must be strictly public
  for (const record of records) {
    if (!isPublicIpAddress(record.address)) {
      throw new SafeFetchError(
        'blocked_network',
        `Refused connection to ${cleanHost} because it resolved to a non-public or restricted IP address.`
      );
    }
  }

  // Prefer IPv4 when available for broader sandbox compatibility, fallback to first record
  return records.find((r) => r.family === 4) || records[0];
}

function performPinnedRequest(
  url: URL,
  pinned: { address: string; family: number },
  method: 'GET' | 'HEAD',
  timeoutMs: number,
  maxBytes: number,
  allowedContentTypes?: string[],
  signal?: AbortSignal
): Promise<{ statusCode: number; headers: Record<string, string>; contentType: string; body: string; byteLength: number }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new SafeFetchError('aborted', 'Audit cancelled by user.'));
      return;
    }

    const isHttps = url.protocol === 'https:';
    const mod = isHttps ? https : http;
    const reqPath = `${url.pathname || '/'}${url.search || ''}`;

    const requestOptions: https.RequestOptions = {
      method,
      hostname: url.hostname,
      port: isHttps ? 443 : 80,
      path: reqPath,
      servername: isHttps && !net.isIP(url.hostname.replace(/^\[|\]$/g, '')) ? url.hostname : undefined,
      lookup: (_hostname, _opts, cb) => {
        cb(null, pinned.address, pinned.family);
      },
      headers: {
        Host: url.hostname,
        'User-Agent': BRAND.crawlerUserAgent,
        Accept:
          allowedContentTypes?.includes('application/xml')
            ? 'application/xml, text/xml, text/plain;q=0.8, */*;q=0.1'
            : allowedContentTypes?.includes('text/plain')
              ? 'text/plain, */*;q=0.1'
              : 'text/html, application/xhtml+xml;q=0.9, */*;q=0.1',
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'identity', // Keep response byte counting exact & simple
        Connection: 'close',
      },
      timeout: timeoutMs,
    };

    let settled = false;
    const finish = (err: Error | null, value?: { statusCode: number; headers: Record<string, string>; contentType: string; body: string; byteLength: number }) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else if (value) resolve(value);
    };

    const req = mod.request(requestOptions, (res) => {
      const statusCode = res.statusCode ?? 0;
      const flatHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) {
        if (typeof v === 'string') flatHeaders[k.toLowerCase()] = v;
        else if (Array.isArray(v)) flatHeaders[k.toLowerCase()] = v.join(', ');
      }
      const rawCt = flatHeaders['content-type'] || '';
      const contentType = rawCt.split(';')[0].trim().toLowerCase();

      // For redirects or HEAD requests, don't read body
      if (method === 'HEAD' || (statusCode >= 300 && statusCode < 400 && flatHeaders['location'])) {
        res.resume();
        finish(null, { statusCode, headers: flatHeaders, contentType, body: '', byteLength: 0 });
        return;
      }

      // Check content-type only for non-error responses when strict list provided
      if (
        allowedContentTypes &&
        allowedContentTypes.length > 0 &&
        statusCode >= 200 &&
        statusCode < 300 &&
        contentType &&
        !allowedContentTypes.some((allowed) => contentType === allowed || contentType.endsWith(allowed))
      ) {
        res.destroy();
        finish(
          new SafeFetchError(
            'unsupported_type',
            `Unsupported content type "${contentType}". Only public HTML pages can be audited.`
          )
        );
        return;
      }

      const chunks: Buffer[] = [];
      let total = 0;

      res.on('data', (chunk: Buffer) => {
        total += chunk.length;
        if (total > maxBytes) {
          res.destroy();
          req.destroy();
          finish(
            new SafeFetchError(
              'too_large',
              `Response exceeded the ${(maxBytes / 1_000_000).toFixed(1)} MB safety limit.`
            )
          );
          return;
        }
        chunks.push(chunk);
      });

      res.on('end', () => {
        const buffer = Buffer.concat(chunks);
        // Basic charset detection (defaults to utf-8)
        let body = buffer.toString('utf8');
        if (/charset\s*=\s*["']?iso-8859-1|latin1/i.test(rawCt)) {
          body = buffer.toString('latin1');
        }
        finish(null, { statusCode, headers: flatHeaders, contentType, body, byteLength: total });
      });

      res.on('error', (err) => {
        finish(new SafeFetchError('network_error', `Connection interrupted: ${err.message}`));
      });
    });

    const onAbort = () => {
      req.destroy();
      finish(new SafeFetchError('aborted', 'Audit cancelled by user.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    req.on('timeout', () => {
      req.destroy();
      finish(new SafeFetchError('timeout', `Request timed out after ${Math.round(timeoutMs / 1000)} seconds.`));
    });

    req.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ECONNREFUSED' || err.code === 'EHOSTUNREACH') {
        finish(new SafeFetchError('network_error', 'Could not connect to the website server.'));
      } else if (err.code === 'ENOTFOUND') {
        finish(new SafeFetchError('network_error', 'The domain name could not be found.'));
      } else if (err.code === 'CERT_HAS_EXPIRED' || err.code?.startsWith('UNABLE_TO_VERIFY')) {
        finish(new SafeFetchError('network_error', `TLS certificate verification failed (${err.code}).`));
      } else {
        finish(new SafeFetchError('network_error', `Network error while fetching page: ${err.message}`));
      }
    });

    req.end();
  });
}

/**
 * Shared safe fetch used for every page, redirect, robots.txt, and sitemap request.
 * Rechecks URL policy and DNS resolution on every single redirect hop.
 */
export async function safeFetch(
  inputUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeFetchResponse> {
  const startedAt = Date.now();
  const method = options.method ?? 'GET';
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const redirectChain: RedirectHop[] = [];

  let currentUrl = normalizeInputUrl(inputUrl);
  const requestedUrl = currentUrl.toString();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    if (options.signal?.aborted) {
      throw new SafeFetchError('aborted', 'Audit cancelled by user.', redirectChain);
    }

    const pinned = await resolveAndVerifyPublicAddress(currentUrl.hostname, options.resolveHost).catch(
      (err) => {
        if (err instanceof SafeFetchError) {
          throw new SafeFetchError(err.code, err.message, redirectChain);
        }
        throw err;
      }
    );

    const res = await performPinnedRequest(
      currentUrl,
      pinned,
      method,
      timeoutMs,
      maxBytes,
      options.allowedContentTypes,
      options.signal
    ).catch((err) => {
      if (err instanceof SafeFetchError) {
        throw new SafeFetchError(err.code, err.message, redirectChain);
      }
      throw err;
    });

    const isRedirect = res.statusCode >= 300 && res.statusCode < 400 && Boolean(res.headers['location']);
    if (!isRedirect) {
      return {
        requestedUrl,
        finalUrl: currentUrl.toString(),
        statusCode: res.statusCode,
        headers: res.headers,
        contentType: res.contentType,
        body: res.body,
        byteLength: res.byteLength,
        redirectChain,
        durationMs: Date.now() - startedAt,
      };
    }

    const location = res.headers['location'];
    redirectChain.push({
      url: currentUrl.toString(),
      statusCode: res.statusCode,
      location,
    });

    if (hop >= maxRedirects) {
      throw new SafeFetchError(
        'too_many_redirects',
        `Stopped after ${maxRedirects} redirects to avoid a redirect loop.`,
        redirectChain
      );
    }

    let nextUrl: URL;
    try {
      nextUrl = new URL(location, currentUrl.toString());
    } catch {
      throw new SafeFetchError(
        'malformed_url',
        `Website returned an invalid redirect location: ${location}`,
        redirectChain
      );
    }

    // Re-validate redirect target scheme, credentials, port, hostname
    try {
      currentUrl = normalizeInputUrl(nextUrl.toString());
    } catch (err) {
      if (err instanceof SafeFetchError) {
        throw new SafeFetchError(
          err.code,
          `Redirect refused safely: ${err.message}`,
          redirectChain
        );
      }
      throw err;
    }

    // Prevent simple loops
    if (redirectChain.filter((h) => h.url === currentUrl.toString()).length > 0) {
      throw new SafeFetchError(
        'too_many_redirects',
        'Website entered a redirect loop.',
        redirectChain
      );
    }
  }

  throw new SafeFetchError('too_many_redirects', 'Too many redirects.', redirectChain);
}
