import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { BRAND } from '../../src/shared/brand.ts';
import { SCORING_CATEGORIES } from '../../src/shared/scoringConfig.ts';
import type { AuditResult } from '../../src/shared/types.ts';

// Unicode TTF fonts (present in Linux/Cloud Run images) with safe built-in fallback
const FONT_REGULAR_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_BOLD_PATH = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const HAS_UNICODE_FONTS = fs.existsSync(FONT_REGULAR_PATH) && fs.existsSync(FONT_BOLD_PATH);

const FONT_REGULAR = HAS_UNICODE_FONTS ? 'DejaVu' : 'Helvetica';
const FONT_BOLD = HAS_UNICODE_FONTS ? 'DejaVu-Bold' : 'Helvetica-Bold';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const MARGIN = 44;
const CONTENT_WIDTH = A4_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = A4_HEIGHT - 54;

/**
 * Neutralizes spreadsheet formulas (OWASP CSV Injection defense).
 * Prefixes values starting with =, +, -, @, tab, or CR with a single quote.
 */
export function csvEscape(raw: unknown): string {
  let str = raw === null || raw === undefined ? '' : String(raw);
  // Neutralize formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateKeywordsCsv(audit: AuditResult): string {
  const headers = [
    'Keyword',
    'Source',
    'Primary For Page',
    'Topic',
    'Intent',
    'Relevance (Editorial)',
    'Local Variation',
    'Related Variants',
    'Target Page',
    'Suggested Placement',
    'Reason',
    'Data Label',
  ];

  const dataLabel = audit.isSample ? 'Sample data' : 'Live audit';
  const rows = audit.ai.keywords.map((k) => [
    k.keyword,
    k.source === 'observed' ? 'Observed on page' : 'AI-generated opportunity',
    k.isPrimaryForPage ? 'Yes' : 'No',
    k.topic,
    k.intent,
    k.relevance,
    k.localVariation ? 'Yes' : 'No',
    k.variants.join('; '),
    k.targetPage,
    k.suggestedPlacement,
    k.reason,
    dataLabel,
  ]);

  const lines = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))];
  // UTF-8 BOM for proper international text display in Excel/Sheets
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function generateIssuesCsv(audit: AuditResult): string {
  const headers = [
    'Title',
    'Category',
    'Severity',
    'Status',
    'Origin',
    'Primary URL',
    'Affected URLs Count',
    'All Affected URLs',
    'Observed Evidence',
    'Directive',
    'Explanation',
    'Recommended Fix',
    'Suggested Owner',
    'Effort',
    'How to Verify',
    'Expected Benefit',
    'Data Label',
  ];

  const dataLabel = audit.isSample ? 'Sample data' : 'Live audit';
  const rows = audit.findings.map((f) => [
    f.title,
    SCORING_CATEGORIES.find((c) => c.id === f.category)?.label || f.category,
    f.severity,
    f.status,
    f.origin === 'measured'
      ? 'Measured'
      : f.origin === 'ai_suggestion'
        ? 'AI suggestion'
        : 'Manual review',
    f.sourceUrl,
    f.affectedUrls.length || 1,
    f.affectedUrls.join('\n'),
    f.observedEvidence,
    f.directive || '',
    f.explanation,
    f.fix,
    f.owner,
    f.effort,
    f.verifyStep,
    f.expectedBenefit,
    dataLabel,
  ]);

  const lines = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))];
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function formatReportFilename(domain: string, suffix: string, ext: 'pdf' | 'csv', createdAt: string): string {
  const safeDomain = domain
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 60) || 'website';
  const datePart = (createdAt || new Date().toISOString()).slice(0, 10);
  return `${safeDomain}-${suffix}-${datePart}.${ext}`;
}

function safeText(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

/**
 * Generates a real, selectable-text A4 PDF directly from the saved AuditResult snapshot.
 * Supports Unicode text (via DejaVuSans TTF), proper wrapping, repeated table headers,
 * clean page breaks (no blank pages), and "Page X of Y" numbering.
 */
export async function generateAuditPdf(
  audit: AuditResult,
  variant: 'summary' | 'full'
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: `${BRAND.name} ${variant === 'summary' ? 'Executive Summary' : 'Full Audit Report'} - ${audit.domain}`,
        Author: BRAND.name,
        Subject: `${BRAND.tagline} for ${audit.domain}`,
        CreationDate: new Date(audit.createdAt || Date.now()),
      },
    });

    if (HAS_UNICODE_FONTS) {
      doc.registerFont('DejaVu', FONT_REGULAR_PATH);
      doc.registerFont('DejaVu-Bold', FONT_BOLD_PATH);
    }

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const navy = BRAND.colors.navy;
    const orange = BRAND.colors.orange;
    const muted = '#475569';
    const border = '#CBD5E1';
    const softBg = '#F1F5F9';

    let y = MARGIN;

    const ensureSpace = (needed: number, onNewPage?: () => void) => {
      if (y + needed > BOTTOM_LIMIT) {
        doc.addPage();
        y = MARGIN + 8;
        if (onNewPage) onNewPage();
      }
    };

    const sectionTitle = (title: string, subtitle?: string) => {
      ensureSpace(46);
      y += 6;
      doc.font(FONT_BOLD).fontSize(12.5).fillColor(navy).text(safeText(title), MARGIN, y, { width: CONTENT_WIDTH });
      y = doc.y + 2;
      doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).strokeColor(orange).lineWidth(1.5).stroke();
      y += 6;
      if (subtitle) {
        doc.font(FONT_REGULAR).fontSize(8.5).fillColor(muted).text(safeText(subtitle), MARGIN, y, { width: CONTENT_WIDTH });
        y = doc.y + 6;
      }
    };

    const drawTable = (
      columns: Array<{ label: string; width: number; align?: 'left' | 'right' | 'center' }>,
      rows: string[][],
      fontSize = 8
    ) => {
      const renderHeader = () => {
        const headerH = 20;
        doc.rect(MARGIN, y, CONTENT_WIDTH, headerH).fill(navy);
        let x = MARGIN + 5;
        doc.font(FONT_BOLD).fontSize(fontSize).fillColor('#FFFFFF');
        for (const col of columns) {
          doc.text(safeText(col.label), x, y + 6, {
            width: col.width - 10,
            align: col.align || 'left',
            lineBreak: false,
          });
          x += col.width;
        }
        y += headerH;
      };

      ensureSpace(44);
      renderHeader();

      rows.forEach((row, rIdx) => {
        // Measure tallest cell first so rows never clip or split awkwardly
        doc.font(FONT_REGULAR).fontSize(fontSize);
        let maxH = 16;
        row.forEach((cell, cIdx) => {
          const w = columns[cIdx].width - 10;
          const h = doc.heightOfString(safeText(cell || '—'), { width: w });
          if (h + 8 > maxH) maxH = h + 8;
        });

        // Cap extreme single-cell height to keep pages balanced
        maxH = Math.min(maxH, 160);
        if (y + maxH > BOTTOM_LIMIT) {
          doc.addPage();
          y = MARGIN + 8;
          renderHeader(); // Repeat table header on new page!
        }

        if (rIdx % 2 === 1) {
          doc.rect(MARGIN, y, CONTENT_WIDTH, maxH).fill('#F8FAFC');
        }
        doc.rect(MARGIN, y, CONTENT_WIDTH, maxH).strokeColor(border).lineWidth(0.5).stroke();

        let x = MARGIN + 5;
        doc.font(FONT_REGULAR).fontSize(fontSize).fillColor('#0F172A');
        row.forEach((cell, cIdx) => {
          const w = columns[cIdx].width - 10;
          doc.text(safeText(cell || '—'), x, y + 4, {
            width: w,
            height: maxH - 6,
            align: columns[cIdx].align || 'left',
            ellipsis: true,
          });
          x += columns[cIdx].width;
        });
        y += maxH;
      });
      y += 10;
    };

    // ================= PAGE 1: EXECUTIVE SUMMARY =================
    // Top Brand Header Bar
    doc.rect(0, 0, A4_WIDTH, 76).fill(navy);
    doc.font(FONT_BOLD).fontSize(19).fillColor('#FFFFFF').text(BRAND.name, MARGIN, 20, { continued: true });
    doc.font(FONT_REGULAR).fontSize(11).fillColor('#CBD5E1').text(`  |  ${BRAND.tagline}`);
    doc.font(FONT_REGULAR).fontSize(9.5).fillColor('#E2E8F0').text(
      `${audit.domain}  ·  ${new Date(audit.createdAt).toISOString().slice(0, 10)}  ·  ${audit.crawl.scopeLabel}`,
      MARGIN,
      48,
      { width: CONTENT_WIDTH, ellipsis: true }
    );

    if (audit.isSample) {
      doc.rect(A4_WIDTH - MARGIN - 96, 18, 96, 20).fill(orange);
      doc.font(FONT_BOLD).fontSize(8.5).fillColor(navy).text('SAMPLE DATA', A4_WIDTH - MARGIN - 96, 24, {
        width: 96,
        align: 'center',
      });
    }

    y = 92;

    if (audit.isSample) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, 22).fill('#FFF7ED').strokeColor(orange).lineWidth(1).stroke();
      doc.font(FONT_BOLD).fontSize(8.5).fillColor('#9A3412').text(
        'SAMPLE DATA — Demonstration report for illustration. Run a live audit to analyse your own website.',
        MARGIN + 8,
        y + 7,
        { width: CONTENT_WIDTH - 16 }
      );
      y += 30;
    }

    // Score & Scope Summary Box
    const scoreBoxH = 82;
    doc.rect(MARGIN, y, CONTENT_WIDTH, scoreBoxH).fill(softBg).strokeColor(border).lineWidth(0.75).stroke();

    // Score block on left
    doc.rect(MARGIN, y, 138, scoreBoxH).fill(navy);
    doc.font(FONT_REGULAR).fontSize(8).fillColor('#CBD5E1').text(BRAND.scoreLabel, MARGIN + 10, y + 12, { width: 118, align: 'center' });
    doc.font(FONT_BOLD)
      .fontSize(audit.scoring.overallScore !== null ? 30 : 14)
      .fillColor('#FFFFFF')
      .text(
        audit.scoring.overallScore !== null ? `${audit.scoring.overallScore}` : 'Insufficient data',
        MARGIN + 10,
        audit.scoring.overallScore !== null ? y + 26 : y + 34,
        { width: 118, align: 'center' }
      );
    const partialTag =
      audit.scoring.overallScore === null
        ? 'Withheld'
        : audit.scoring.isPartial
          ? 'Partial audit'
          : 'Complete audit';
    doc.font(FONT_REGULAR).fontSize(8).fillColor(orange).text(partialTag, MARGIN + 10, y + 62, { width: 118, align: 'center' });

    // Coverage & Metadata on right
    const infoX = MARGIN + 152;
    const infoW = CONTENT_WIDTH - 162;
    doc.font(FONT_BOLD).fontSize(9.5).fillColor(navy).text('Audit Overview & Coverage', infoX, y + 10, { width: infoW });
    doc.font(FONT_REGULAR).fontSize(8.2).fillColor('#1E293B');
    const coverageLine = `Verified checks: ${audit.scoring.verifiedChecksTotal} of ${audit.scoring.applicableChecksTotal} applicable (${audit.scoring.notVerifiedTotal} not verified · ${audit.scoring.notApplicableTotal} N/A)`;
    doc.text(`URL audited: ${safeText(audit.finalLandingUrl)}`, infoX, y + 25, { width: infoW, ellipsis: true, lineBreak: false });
    doc.text(`Scan type: ${audit.mode === 'sample' ? 'Website sample (up to 10 pages)' : 'Quick audit (exact page)'}`, infoX, y + 39, { width: infoW });
    doc.text(coverageLine, infoX, y + 53, { width: infoW });
    if (audit.scoring.withheldReason) {
      doc.font(FONT_BOLD).fontSize(7.5).fillColor('#B91C1C').text(safeText(audit.scoring.withheldReason), infoX, y + 66, { width: infoW, ellipsis: true });
    } else if (audit.scoring.unavailableCategories.length > 0) {
      doc.font(FONT_REGULAR).fontSize(7.5).fillColor('#B45309').text(
        `Unavailable categories: ${audit.scoring.unavailableCategories.join(', ')}`,
        infoX,
        y + 66,
        { width: infoW }
      );
    }

    y += scoreBoxH + 14;

    // Category Breakdown Table (compact on page 1)
    doc.font(FONT_BOLD).fontSize(10.5).fillColor(navy).text('Category Scores', MARGIN, y);
    y = doc.y + 4;
    const catRows = audit.scoring.categories.map((c) => [
      c.label,
      `${Math.round(c.weight * 100)}%`,
      c.available && c.displayScore !== null ? `${c.displayScore} / 100` : 'Unavailable',
      `${c.verifiedChecks}/${c.applicableChecks}`,
      c.available ? (c.notVerifiedCount > 0 ? 'Partial' : 'Verified') : safeText(c.unavailableReason || 'Unavailable'),
    ]);
    drawTable(
      [
        { label: 'Category', width: 132 },
        { label: 'Weight', width: 52, align: 'right' },
        { label: 'Score', width: 72, align: 'right' },
        { label: 'Coverage', width: 64, align: 'right' },
        { label: 'Status / Note', width: CONTENT_WIDTH - 320 },
      ],
      catRows,
      7.8
    );

    // Top Priorities (Fix these first)
    doc.font(FONT_BOLD).fontSize(10.5).fillColor(navy).text('Fix These First (Top Priorities)', MARGIN, y);
    y = doc.y + 4;
    if (audit.fixFirst.length === 0) {
      doc.font(FONT_REGULAR).fontSize(8.5).fillColor(muted).text('No urgent high-priority problems were identified in the inspected scope.', MARGIN, y, { width: CONTENT_WIDTH });
      y = doc.y + 8;
    } else {
      for (const act of audit.fixFirst.slice(0, 3)) {
        const boxText = `${act.priorityRank}. ${act.title}\nEvidence: ${act.evidence}\nAction: ${act.specificFix}\nOwner: ${act.owner} · Effort: ${act.effort} · Benefit: ${act.expectedBenefit}`;
        doc.font(FONT_REGULAR).fontSize(7.8);
        const h = Math.min(doc.heightOfString(safeText(boxText), { width: CONTENT_WIDTH - 16 }) + 12, 86);
        doc.rect(MARGIN, y, CONTENT_WIDTH, h).fill('#FFFFFF').strokeColor(border).lineWidth(0.75).stroke();
        doc.font(FONT_BOLD).fontSize(8.5).fillColor(navy).text(safeText(`${act.priorityRank}. ${act.title}`), MARGIN + 8, y + 6, { width: CONTENT_WIDTH - 16 });
        doc.font(FONT_REGULAR).fontSize(7.6).fillColor('#334155').text(
          safeText(`Evidence: ${act.evidence}`),
          MARGIN + 8,
          doc.y + 2,
          { width: CONTENT_WIDTH - 16, height: 22, ellipsis: true }
        );
        doc.font(FONT_REGULAR).fontSize(7.6).fillColor('#0F172A').text(
          safeText(`Owner: ${act.owner} · Effort: ${act.effort} · Benefit: ${act.expectedBenefit}`),
          MARGIN + 8,
          y + h - 14,
          { width: CONTENT_WIDTH - 16, ellipsis: true }
        );
        y += h + 6;
      }
    }

    // Plain-English Executive Summary
    if (audit.ai.executiveSummary?.overview) {
      doc.font(FONT_BOLD).fontSize(10.5).fillColor(navy).text('Summary', MARGIN, y + 2);
      y = doc.y + 3;
      doc.font(FONT_REGULAR).fontSize(8.2).fillColor('#1E293B').text(
        safeText(audit.ai.executiveSummary.overview),
        MARGIN,
        y,
        { width: CONTENT_WIDTH, height: 70, ellipsis: true }
      );
      y = doc.y + 8;
    }

    // Limitations & Missing-data notices on page 1
    const limTitle = 'Scope, Limitations & Disclaimer';
    const limItems = [...audit.limitations.slice(0, variant === 'summary' ? 4 : 6), BRAND.disclaimer];
    if (y + 52 < BOTTOM_LIMIT) {
      doc.font(FONT_BOLD).fontSize(9).fillColor(navy).text(limTitle, MARGIN, y);
      y = doc.y + 2;
      doc.font(FONT_REGULAR).fontSize(7.1).fillColor(muted);
      for (const l of limItems) {
        if (y > BOTTOM_LIMIT - 16) break;
        doc.text(`• ${safeText(l)}`, MARGIN, y, { width: CONTENT_WIDTH });
        y = doc.y + 1.5;
      }
    }

    // ================= FULL REPORT SECTIONS =================
    if (variant === 'full') {
      doc.addPage();
      y = MARGIN + 8;

      // Detailed Findings & Evidence
      sectionTitle(
        'Detailed Findings & Evidence',
        'Measured results, AI suggestions, and manual-review items grouped by issue.'
      );
      if (audit.findings.length === 0) {
        doc.font(FONT_REGULAR).fontSize(9).fillColor(muted).text('No issues recorded in this audit.', MARGIN, y);
        y = doc.y + 10;
      } else {
        const findingRows = audit.findings.map((f) => [
          `${f.title}\n(${f.origin === 'measured' ? 'Measured' : f.origin === 'ai_suggestion' ? 'AI suggestion' : 'Manual review'})`,
          f.severity.toUpperCase(),
          f.status.replace('_', ' '),
          `${f.observedEvidence}${f.affectedUrls.length > 1 ? `\n[${f.affectedUrls.length} pages affected]` : ''}`,
          `${f.fix}\nVerify: ${f.verifyStep}`,
        ]);
        drawTable(
          [
            { label: 'Finding', width: 112 },
            { label: 'Severity', width: 52 },
            { label: 'Status', width: 56 },
            { label: 'Evidence', width: 138 },
            { label: 'Fix & Verify', width: CONTENT_WIDTH - 358 },
          ],
          findingRows,
          7.2
        );
      }

      // On-page Rewrites
      if (audit.ai.rewrites.length > 0) {
        sectionTitle(
          'Suggested On-Page Rewrites',
          'AI suggestions — review and confirm accuracy before publishing. Actual search snippets may differ.'
        );
        const rwRows: string[][] = [];
        for (const r of audit.ai.rewrites) {
          rwRows.push([r.url, 'Title', r.currentTitle || '(missing)', r.suggestedTitle]);
          rwRows.push([r.url, 'Meta desc.', r.currentMeta || '(missing)', r.suggestedMeta]);
          rwRows.push([r.url, 'H1 heading', r.currentH1 || '(missing)', r.suggestedH1]);
        }
        drawTable(
          [
            { label: 'Page URL', width: 120 },
            { label: 'Element', width: 56 },
            { label: 'Current', width: 162 },
            { label: 'Suggested Rewrite', width: CONTENT_WIDTH - 338 },
          ],
          rwRows,
          7.2
        );
      }

      // Technical Checklist & Performance
      sectionTitle(
        'Technical SEO Checklist & Performance Lab Tests',
        'HTML directives checked on fetched responses. Lab performance scores are simulated tests, not rankings.'
      );
      drawTable(
        [
          { label: 'Check', width: 135 },
          { label: 'Status', width: 68 },
          { label: 'Observed Directive / Value', width: 135 },
          { label: 'Note', width: CONTENT_WIDTH - 338 },
        ],
        audit.technicalChecklist.map((t) => [
          t.label,
          t.status.toUpperCase(),
          t.directiveOrValue,
          t.explanation,
        ]),
        7.2
      );

      const psRows = [
        [
          'Mobile (Lab test)',
          audit.pagespeed.mobile.status === 'ok' ? `${audit.pagespeed.mobile.performanceScore}/100` : 'Unavailable',
          audit.pagespeed.mobile.metrics?.lcp || 'N/A',
          audit.pagespeed.mobile.metrics?.cls || 'N/A',
          audit.pagespeed.mobile.metrics?.tbt || 'N/A',
        ],
        [
          'Desktop (Lab test)',
          audit.pagespeed.desktop.status === 'ok' ? `${audit.pagespeed.desktop.performanceScore}/100` : 'Unavailable',
          audit.pagespeed.desktop.metrics?.lcp || 'N/A',
          audit.pagespeed.desktop.metrics?.cls || 'N/A',
          audit.pagespeed.desktop.metrics?.tbt || 'N/A',
        ],
      ];
      drawTable(
        [
          { label: 'PageSpeed Device', width: 125 },
          { label: 'Lighthouse Score', width: 95, align: 'right' },
          { label: 'LCP', width: 90, align: 'right' },
          { label: 'CLS', width: 90, align: 'right' },
          { label: 'TBT', width: CONTENT_WIDTH - 400, align: 'right' },
        ],
        psRows,
        7.8
      );

      // Keywords
      if (audit.ai.keywords.length > 0) {
        sectionTitle(
          'Keyword Opportunities',
          'Relevance is an editorial judgement. Search volume, CPC, difficulty, and ranking figures are intentionally omitted without a live provider.'
        );
        drawTable(
          [
            { label: 'Keyword', width: 128 },
            { label: 'Source', width: 68 },
            { label: 'Topic / Intent', width: 100 },
            { label: 'Rel.', width: 42 },
            { label: 'Target Page', width: 92 },
            { label: 'Placement', width: CONTENT_WIDTH - 430 },
          ],
          audit.ai.keywords.map((k) => [
            `${k.keyword}${k.isPrimaryForPage ? ' [Primary]' : ''}`,
            k.source === 'observed' ? 'Observed' : 'AI idea',
            `${k.topic} · ${k.intent}`,
            k.relevance,
            k.targetPage,
            k.suggestedPlacement,
          ]),
          7.0
        );
      }

      // AI Search Recommendations
      if (audit.ai.aiSearch) {
        sectionTitle(
          'AI Search Readiness Estimate',
          'Diagnostic estimate of how clearly facts and answers are presented. Does not measure mentions or citations in AI products.'
        );
        drawTable(
          [
            { label: 'Customer Question', width: 125 },
            { label: 'Status', width: 52 },
            { label: 'Suggested Answer / Gap', width: 205 },
            { label: 'Recommended Page & Section', width: CONTENT_WIDTH - 382 },
          ],
          audit.ai.aiSearch.questions.map((q) => [
            q.question,
            q.answeredStatus,
            `${q.suggestedAnswer}${q.informationGap ? `\nGap: ${q.informationGap}` : ''}`,
            `${q.recommendedPage}\n${q.recommendedSection}`,
          ]),
          7.2
        );
      }

      // Action Plan
      sectionTitle('Phased Action Plan', 'Prioritised under Today, Next 7 days, and Next 30 days.');
      drawTable(
        [
          { label: 'Timeframe', width: 68 },
          { label: 'Action', width: 155 },
          { label: 'Owner', width: 66 },
          { label: 'Effort', width: 46 },
          { label: 'Pages', width: 38, align: 'right' },
          { label: 'Verification Step', width: CONTENT_WIDTH - 373 },
        ],
        audit.actionPlan.map((a) => [
          a.bucket === 'today' ? 'Today' : a.bucket === 'next_7_days' ? 'Next 7 days' : 'Next 30 days',
          a.title,
          a.owner,
          a.effort,
          String(a.affectedCount),
          a.verifyStep,
        ]),
        7.2
      );

      // Audited URLs
      sectionTitle('Audited & Skipped URLs', `Scope: ${audit.crawl.scopeLabel}`);
      drawTable(
        [
          { label: 'Requested URL', width: 195 },
          { label: 'Status', width: 65 },
          { label: 'HTTP', width: 40, align: 'right' },
          { label: 'Notes / Reason', width: CONTENT_WIDTH - 300 },
        ],
        audit.crawl.pages.map((p) => [
          p.requestedUrl,
          p.status,
          p.statusCode ? String(p.statusCode) : '—',
          p.reason || (p.status === 'checked' ? `${p.wordCount ?? 0} words extracted` : ''),
        ]),
        7.0
      );

      // Scoring Method
      sectionTitle('How Scoring Works', 'Transparent, reproducible formula computed in application code.');
      doc.font(FONT_REGULAR).fontSize(8).fillColor('#1E293B').text(
        safeText(
          'Pass = 1.0, Needs improvement = 0.5, Fail = 0.0. Not applicable and Not verified items are excluded from the grade and counted separately. ' +
            'For page-level checks, verified page results are averaged first; then eligible checks in each category are averaged and multiplied by 100. ' +
            'Performance averages available mobile and desktop Lighthouse lab scores. ' +
            'The overall MarketRizz audit score is the weighted average of available category scores (rounded only for display). ' +
            'If fewer than two categories can be assessed or the main page cannot be read, the overall score is withheld as "Insufficient data".'
        ),
        MARGIN,
        y,
        { width: CONTENT_WIDTH }
      );
      y = doc.y + 8;

      drawTable(
        [
          { label: 'Category', width: 140 },
          { label: 'Weight', width: 60, align: 'right' },
          { label: 'What Is Assessed', width: CONTENT_WIDTH - 200 },
        ],
        SCORING_CATEGORIES.map((c) => [c.label, `${Math.round(c.weight * 100)}%`, c.description]),
        7.5
      );
    }

    // Stamp running footer & page numbers on every page cleanly without triggering blank pages
    const range = doc.bufferedPageRange();
    const total = range.count;
    for (let i = range.start; i < range.start + total; i += 1) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const pageNum = i - range.start + 1;
      doc.moveTo(MARGIN, A4_HEIGHT - 36).lineTo(MARGIN + CONTENT_WIDTH, A4_HEIGHT - 36).strokeColor(border).lineWidth(0.5).stroke();
      doc.font(FONT_REGULAR).fontSize(7.2).fillColor(muted).text(
        `${BRAND.name}  ·  ${audit.domain}${audit.isSample ? '  ·  SAMPLE DATA' : ''}`,
        MARGIN,
        A4_HEIGHT - 28,
        { width: CONTENT_WIDTH - 90, lineBreak: false, ellipsis: true }
      );
      doc.text(`Page ${pageNum} of ${total}`, A4_WIDTH - MARGIN - 80, A4_HEIGHT - 28, {
        width: 80,
        align: 'right',
        lineBreak: false,
      });
      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  });
}
