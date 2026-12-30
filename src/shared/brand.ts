/**
 * Editable brand configuration for MarketRizz.
 * Change values here to rebrand the dashboard, PDFs, and CSV headers.
 */
export interface BrandConfig {
  name: string;
  tagline: string;
  scoreLabel: string;
  colors: {
    navy: string;
    navySoft: string;
    orange: string;
    orangeHover: string;
    orangeText: string;
    card: string;
    background: string;
    border: string;
    muted: string;
    pass: string;
    warn: string;
    fail: string;
  };
  crawlerUserAgent: string;
  crawlerBotName: string;
  disclaimer: string;
}

export const BRAND: BrandConfig = {
  name: 'MarketRizz',
  tagline: 'Digital Marketing Audit',
  scoreLabel: 'MarketRizz audit score',
  colors: {
    navy: '#0C1626',
    navySoft: '#16243A',
    orange: '#FF853D',
    orangeHover: '#F07128',
    orangeText: '#0C1626', // Dark text on orange buttons for strong contrast
    card: '#FFFFFF',
    background: '#F4F6F9',
    border: '#DCE2EA',
    muted: '#526071',
    pass: '#15803D',
    warn: '#B45309',
    fail: '#B91C1C',
  },
  crawlerUserAgent: 'MarketRizzAuditBot/1.0 (+public-audit)',
  crawlerBotName: 'MarketRizzAuditBot',
  disclaimer:
    'This report is a custom diagnostic estimate based on publicly fetched HTML, lab performance tests, and editorial guidance. It is not a Google ranking score and does not guarantee indexing or traffic outcomes.',
};
