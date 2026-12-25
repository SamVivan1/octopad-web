// Pure ES module Markdown renderer (no DOM dependency).

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'section';
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function isSafeHref(href) {
  return /^(https?:\/\/|#|\/|\.\.?\/)/i.test(href);
}

function formatInline(text) {
  const placeholders = [];
  const hold = (html) => {
    const token = `\x00${placeholders.length}\x00`;
    placeholders.push(html);
    return token;
  };

  // 1. Protect inline code spans first so *, _, <, > inside code are untouched.
  let out = text.replace(/`([^`]+)`/g, (_, code) => hold(`<code>${escapeHtml(code)}</code>`));

  // 2. Escape remaining raw HTML.
  out = escapeHtml(out);

  // 3. Links [label](href)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, rawHref) => {
    const href = rawHref.replace(/&amp;/g, '&');
    if (!isSafeHref(href)) return label;
    const isExternal = /^https?:\/\//i.test(href);
    const extra = isExternal ? ' target="_blank" rel="noopener"' : '';
    return hold(`<a href="${escapeAttr(href)}"${extra}>${label}</a>`);
  });

  // 4. Bold and italic (asterisk only, so snake_case identifiers stay intact).
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

  // 5. Restore placeholders (run twice in case a link label contained inline code).
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/\x00(\d+)\x00/g, (_, i) => placeholders[Number(i)]);
  }
  return out;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlign(line) {
  const cells = splitTableRow(line);
  if (!cells.length) return null;
  const aligns = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) aligns.push('center');
    else if (cell.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

export function stripMarkdown(md) {
  return String(md)
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?/, '').replace(/```$/, ' '))
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?\[!(NOTE|TIP|WARNING)\]\s*/gim, '')
    .replace(/^>\s?/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\|/g, ' ')
    .replace(/^:?-{3,}:?$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function renderMarkdown(md, pageId = '') {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  const headings = [];
  const slugCounts = new Map();

  const nextSlug = (rawText) => {
    const base = slugify(rawText);
    const seen = slugCounts.get(base) || 0;
    slugCounts.set(base, seen + 1);
    return seen === 0 ? base : `${base}-${seen + 1}`;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines.
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block.
    const fence = line.match(/^```([\w-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || 'text';
      const body = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      html.push(
        `<div class="code-block">` +
          `<div class="code-head"><span>${escapeHtml(lang)}</span><button type="button" class="copy-btn" data-copy>Copy</button></div>` +
          `<pre><code>${escapeHtml(body.join('\n'))}</code></pre>` +
        `</div>`
      );
      continue;
    }

    // Horizontal rule.
    if (/^(-{3,}|\*{3,})\s*$/.test(line.trim())) {
      html.push('<hr>');
      i++;
      continue;
    }

    // Headings (#, ##, ###).
    const h = line.match(/^(#{1,3})\s+(.+)$/);
    if (h) {
      const level = h[1].length;
      const rawText = h[2].trim();
      const plainText = stripMarkdown(rawText);
      if (level === 1) {
        html.push(`<h1>${formatInline(rawText)}</h1>`);
      } else {
        const id = nextSlug(plainText);
        headings.push({ level, text: plainText, id });
        const href = pageId ? `#${pageId}/${id}` : `#${id}`;
        html.push(
          `<h${level} id="${escapeAttr(id)}">${formatInline(rawText)} ` +
          `<a class="anchor" href="${escapeAttr(href)}" aria-label="Link to ${escapeAttr(plainText)}">#</a></h${level}>`
        );
      }
      i++;
      continue;
    }

    // Blockquote / GitHub-style callouts.
    if (/^>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      const calloutMatch = quoteLines[0].match(/^\[!(NOTE|TIP|WARNING)\]\s*(.*)$/i);
      if (calloutMatch) {
        const kind = calloutMatch[1].toLowerCase();
        const title = kind.charAt(0).toUpperCase() + kind.slice(1);
        const rest = [calloutMatch[2], ...quoteLines.slice(1)].filter((s) => s.trim().length > 0).join(' ');
        html.push(
          `<blockquote class="callout callout-${kind}">` +
            `<p class="callout-title">${title}</p>` +
            `<p>${formatInline(rest)}</p>` +
          `</blockquote>`
        );
      } else {
        html.push(`<blockquote><p>${formatInline(quoteLines.join(' ').trim())}</p></blockquote>`);
      }
      continue;
    }

    // Pipe table.
    if (line.includes('|') && i + 1 < lines.length) {
      const aligns = parseTableAlign(lines[i + 1]);
      if (aligns) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
          rows.push(splitTableRow(lines[i]));
          i++;
        }
        const ths = headers
          .map((cell, col) => {
            const align = aligns[col] && aligns[col] !== 'left' ? ` style="text-align:${aligns[col]}"` : '';
            return `<th${align}>${formatInline(cell)}</th>`;
          })
          .join('');
        const trs = rows
          .map((row) => {
            const tds = headers
              .map((_, col) => {
                const align = aligns[col] && aligns[col] !== 'left' ? ` style="text-align:${aligns[col]}"` : '';
                return `<td${align}>${formatInline(row[col] ?? '')}</td>`;
              })
              .join('');
            return `<tr>${tds}</tr>`;
          })
          .join('');
        html.push(
          `<div class="table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`
        );
        continue;
      }
    }

    // Unordered list.
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        let itemText = lines[i].replace(/^\s*[-*]\s+/, '').trim();
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^\s*[-*]\s+/.test(lines[i]) &&
          !/^\s*\d+\.\s+/.test(lines[i]) &&
          !/^(#{1,3}\s|```|>)/.test(lines[i])
        ) {
          itemText += ` ${lines[i].trim()}`;
          i++;
        }
        items.push(`<li>${formatInline(itemText)}</li>`);
      }
      html.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list.
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        let itemText = lines[i].replace(/^\s*\d+\.\s+/, '').trim();
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^\s*\d+\.\s+/.test(lines[i]) &&
          !/^\s*[-*]\s+/.test(lines[i]) &&
          !/^(#{1,3}\s|```|>)/.test(lines[i])
        ) {
          itemText += ` ${lines[i].trim()}`;
          i++;
        }
        items.push(`<li>${formatInline(itemText)}</li>`);
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph.
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3}\s|```|>|-{3,}$|\*{3,}$|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && parseTableAlign(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length) {
      html.push(`<p>${formatInline(paraLines.join(' '))}</p>`);
    }
  }

  return { html: html.join('\n'), headings };
}
