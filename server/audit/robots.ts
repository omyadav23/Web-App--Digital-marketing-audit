import { BRAND } from '../../src/shared/brand.ts';
import { safeFetch, SafeFetchError } from './safeFetch.ts';

interface RobotRule {
  allow: boolean;
  pattern: string;
  regex: RegExp;
}

export interface ParsedRobots {
  url: string;
  status: 'allowed' | 'disallowed' | 'missing' | 'inaccessible' | 'error';
  statusCode?: number;
  sitemapUrls: string[];
  rulesForBot: RobotRule[];
  note: string;
  isAllowed: (pathAndSearch: string) => boolean;
}

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  if (pattern.endsWith('$')) {
    return new RegExp('^' + escaped.slice(0, -2) + '$');
  }
  return new RegExp('^' + escaped);
}

export function parseRobotsTxt(url: string, content: string, botName = BRAND.crawlerBotName): ParsedRobots {
  const lines = content.split(/\r?\n/);
  const sitemapUrls: string[] = [];

  interface Group {
    agents: string[];
    rules: RobotRule[];
  }

  const groups: Group[] = [];
  let currentGroup: Group | null = null;
  let lastWasAgent = false;

  for (const rawLine of lines) {
    const line = rawLine.split('#')[0].trim();
    if (!line) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === 'sitemap') {
      if (value && /^https?:\/\//i.test(value)) {
        sitemapUrls.push(value);
      }
      continue;
    }

    if (field === 'user-agent') {
      if (!currentGroup || !lastWasAgent) {
        currentGroup = { agents: [], rules: [] };
        groups.push(currentGroup);
      }
      currentGroup.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }

    lastWasAgent = false;
    if (!currentGroup) continue;

    if (field === 'disallow' || field === 'allow') {
      if (!value) continue; // Empty Disallow allows everything
      currentGroup.rules.push({
        allow: field === 'allow',
        pattern: value,
        regex: patternToRegex(value),
      });
    }
  }

  const botLower = botName.toLowerCase();
  const specificRules: RobotRule[] = [];
  const wildcardRules: RobotRule[] = [];

  for (const group of groups) {
    if (group.agents.some((a) => botLower.includes(a) && a !== '*')) {
      specificRules.push(...group.rules);
    } else if (group.agents.includes('*')) {
      wildcardRules.push(...group.rules);
    }
  }

  // RFC 9309: specific agent group takes precedence over wildcard
  const rulesForBot = specificRules.length > 0 ? specificRules : wildcardRules;

  const isAllowed = (pathAndSearch: string): boolean => {
    const target = pathAndSearch.startsWith('/') ? pathAndSearch : `/${pathAndSearch}`;
    let bestMatch: { length: number; allow: boolean } | null = null;

    for (const rule of rulesForBot) {
      if (rule.regex.test(target)) {
        const len = rule.pattern.replace(/\$$/, '').length;
        // Longest match wins; tie breaks to Allow (RFC 9309)
        if (!bestMatch || len > bestMatch.length || (len === bestMatch.length && rule.allow)) {
          bestMatch = { length: len, allow: rule.allow };
        }
      }
    }

    return bestMatch ? bestMatch.allow : true;
  };

  return {
    url,
    status: 'allowed',
    statusCode: 200,
    sitemapUrls: Array.from(new Set(sitemapUrls)),
    rulesForBot,
    note:
      rulesForBot.length > 0
        ? `Parsed ${rulesForBot.length} matching rule(s) in robots.txt.`
        : 'robots.txt is reachable with no disallow rules blocking this crawler.',
    isAllowed,
  };
}

export async function fetchRobotsTxt(
  origin: string,
  signal?: AbortSignal,
  resolveHost?: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<ParsedRobots> {
  const robotsUrl = `${origin.replace(/\/$/, '')}/robots.txt`;

  try {
    const res = await safeFetch(robotsUrl, {
      timeoutMs: 7000,
      maxRedirects: 3,
      maxBytes: 250_000,
      signal,
      resolveHost,
    });

    if (res.statusCode === 404 || res.statusCode === 410) {
      return {
        url: robotsUrl,
        status: 'missing',
        statusCode: res.statusCode,
        sitemapUrls: [],
        rulesForBot: [],
        note: `No robots.txt file found (HTTP ${res.statusCode}). Standard crawling is assumed permitted.`,
        isAllowed: () => true,
      };
    }

    if (res.statusCode === 401 || res.statusCode === 403) {
      return {
        url: robotsUrl,
        status: 'inaccessible',
        statusCode: res.statusCode,
        sitemapUrls: [],
        rulesForBot: [],
        note: `robots.txt returned HTTP ${res.statusCode}. Access restrictions were respected.`,
        isAllowed: () => false, // Conservative: respect server restriction
      };
    }

    if (res.statusCode >= 500) {
      return {
        url: robotsUrl,
        status: 'error',
        statusCode: res.statusCode,
        sitemapUrls: [],
        rulesForBot: [],
        note: `robots.txt returned server error HTTP ${res.statusCode}.`,
        isAllowed: () => true,
      };
    }

    if (res.statusCode >= 200 && res.statusCode < 300) {
      return parseRobotsTxt(robotsUrl, res.body);
    }

    return {
      url: robotsUrl,
      status: 'error',
      statusCode: res.statusCode,
      sitemapUrls: [],
      rulesForBot: [],
      note: `robots.txt returned HTTP ${res.statusCode}.`,
      isAllowed: () => true,
    };
  } catch (err) {
    if (err instanceof SafeFetchError && err.code === 'aborted') throw err;
    const msg = err instanceof Error ? err.message : 'Unable to reach robots.txt.';
    return {
      url: robotsUrl,
      status: 'error',
      sitemapUrls: [],
      rulesForBot: [],
      note: `Could not read robots.txt: ${msg}`,
      isAllowed: () => true,
    };
  }
}
