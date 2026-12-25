// Pure ES module search index over rendered documentation pages.
import { slugify, stripMarkdown } from './markdown.js';

export function buildSearchIndex(pages) {
  const entries = [];
  for (const page of pages) {
    const plainBody = stripMarkdown(page.markdown);
    entries.push({
      type: 'page',
      pageId: page.id,
      pageTitle: page.title,
      group: page.group,
      heading: null,
      headingId: null,
      titleLower: page.title.toLowerCase(),
      body: plainBody,
      bodyLower: plainBody.toLowerCase(),
    });

    const slugCounts = new Map();
    const lines = String(page.markdown).replace(/\r\n?/g, '\n').split('\n');
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^```/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const m = line.match(/^#{2,3}\s+(.+)$/);
      if (!m) continue;
      const heading = stripMarkdown(m[1].trim());
      const base = slugify(heading);
      const seen = slugCounts.get(base) || 0;
      slugCounts.set(base, seen + 1);
      const headingId = seen === 0 ? base : `${base}-${seen + 1}`;
      // Capture text until the next heading for section-level matching.
      const sectionLines = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^#{2,3}\s+/.test(lines[j])) break;
        sectionLines.push(lines[j]);
      }
      const sectionBody = stripMarkdown(sectionLines.join('\n'));
      entries.push({
        type: 'section',
        pageId: page.id,
        pageTitle: page.title,
        group: page.group,
        heading,
        headingId,
        titleLower: heading.toLowerCase(),
        body: sectionBody,
        bodyLower: sectionBody.toLowerCase(),
      });
    }
  }
  return entries;
}

function makeSnippet(text, query) {
  if (!text) return '';
  const idx = text.toLowerCase().indexOf(query);
  if (idx < 0) return text.slice(0, 120) + (text.length > 120 ? '...' : '');
  const start = Math.max(0, idx - 36);
  const end = Math.min(text.length, idx + query.length + 84);
  return `${start > 0 ? '...' : ''}${text.slice(start, end).trim()}${end < text.length ? '...' : ''}`;
}

export function searchDocs(index, rawQuery, limit = 8) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query) return [];
  const terms = query.split(/\s+/).filter(Boolean);
  const results = [];
  const seenKeys = new Set();

  for (const entry of index) {
    const titleHit = entry.titleLower.includes(query);
    const bodyHit = entry.bodyLower.includes(query);
    const allTermsInAny = terms.every((t) => entry.titleLower.includes(t) || entry.bodyLower.includes(t));
    if (!titleHit && !bodyHit && !allTermsInAny) continue;

    let score = 0;
    if (entry.type === 'page') {
      if (entry.titleLower === query) score += 120;
      else if (titleHit) score += 90;
      else if (bodyHit) score += 35;
      else score += 20;
    } else {
      if (entry.titleLower === query) score += 100;
      else if (titleHit) score += 75;
      else if (bodyHit) score += 45;
      else score += 15;
    }

    const snippetSource = bodyHit ? entry.body : entry.body;
    const matchTerm = bodyHit ? query : terms.find((t) => entry.bodyLower.includes(t)) || query;
    const key = entry.headingId ? `${entry.pageId}#${entry.headingId}` : entry.pageId;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    results.push({
      pageId: entry.pageId,
      pageTitle: entry.pageTitle,
      group: entry.group,
      heading: entry.heading,
      headingId: entry.headingId,
      snippet: makeSnippet(snippetSource, matchTerm),
      href: entry.headingId ? `#${entry.pageId}/${entry.headingId}` : `#${entry.pageId}`,
      score,
    });
  }

  results.sort((a, b) => b.score - a.score || a.pageTitle.localeCompare(b.pageTitle));
  return results.slice(0, limit);
}
