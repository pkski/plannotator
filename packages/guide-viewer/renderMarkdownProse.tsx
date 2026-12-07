import React from 'react';
import { renderInlineMarkdown, type GuideLinkRenderer } from './renderInlineMarkdown';

const HEADING = /^#{1,6} (.*)$/;
/** A GFM table's delimiter row: `|---|:--:|` (outer pipes optional). */
const TABLE_DELIMITER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

/** Splits a table row into cells: outer pipes dropped, `\|` kept as a literal
 *  pipe, and a pipe inside backticks left in its code span. */
function tableCells(row: string): string[] {
  const s = row.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  const cells: string[] = [];
  let cell = '';
  let inCode = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '|') { cell += '|'; k++; continue; }
    if (c === '`') inCode = !inCode;
    if (c === '|' && !inCode) { cells.push(cell.trim()); cell = ''; continue; }
    cell += c;
  }
  cells.push(cell.trim());
  return cells;
}

/** A table starts at a `|` row followed by a delimiter row with as many cells. */
function startsTable(lines: string[], i: number): boolean {
  const head = lines[i];
  const delim = lines[i + 1];
  return (
    head !== undefined && delim !== undefined &&
    head.trimStart().startsWith('|') && TABLE_DELIMITER.test(delim) &&
    tableCells(head).length === tableCells(delim).length
  );
}

/**
 * Renders a block of markdown-ish prose (paragraphs, `#` to `######` headings, `- `/`* `
 * bullet lists, GFM `|` tables, and `> [!NOTE|IMPORTANT|WARNING]` callouts) into React nodes,
 * with inline markdown (bold/italic/code/links) handled per-line via
 * {@link renderInlineMarkdown}.
 *
 * Used for Guided Review section overviews: short agent-authored prose
 * blocks that don't warrant pulling in a full markdown renderer.
 */
export function renderMarkdownProse(
  text: string,
  opts?: {
    /** 'muted' renders paragraph/bullet text in muted-foreground — used by
     *  Guided Review's narrow overview column; Tour keeps the default. */
    tone?: 'foreground' | 'muted';
    /** Renders guide links (`code:`, `symbol:`, `chapter:`); see renderInlineMarkdown. */
    renderLink?: GuideLinkRenderer;
  },
): React.ReactNode[] {
  if (!text) return [];
  const inline = (t: string) => renderInlineMarkdown(t, opts?.renderLink ? { renderLink: opts.renderLink } : undefined);
  const bodyText = opts?.tone === 'muted' ? 'text-muted-foreground' : 'text-foreground';
  const nodes: React.ReactNode[] = [];
  const lines = text.split('\n');
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block: ``` ... ``` — must be handled at block level, before
    // paragraph collection joins lines with spaces and destroys the newlines.
    if (line.trimStart().startsWith('```')) {
      const codeLines: string[] = [];
      let j = i + 1;
      while (j < lines.length && !lines[j].trimStart().startsWith('```')) {
        codeLines.push(lines[j]);
        j++;
      }
      nodes.push(
        <pre key={key++} className="my-2 overflow-x-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 font-mono text-[11px]">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i = j + 1; // skip the closing fence (or run off the end for an unclosed one)
      continue;
    }

    // Callout block: > [!IMPORTANT] / > [!NOTE] / > [!WARNING]
    const calloutOpener = line.match(/^>\s*\[!(IMPORTANT|NOTE|WARNING)\]\s*(.*)$/i);
    if (calloutOpener) {
      // Type comes from the [!TAG] capture, NOT a whole-line scan — with
      // same-line message text, `> [!NOTE] this is important` would otherwise
      // scan-match "important" and mistype the callout.
      const type = calloutOpener[1].toLowerCase() as 'important' | 'note' | 'warning';
      const calloutLines: string[] = [];
      // The opener's own remainder (single-line form: `> [!NOTE] message`) is
      // the mainline path — our guide prompt tells the model to emit this
      // form — so it must be captured here, not just subsequent `>` lines.
      if (calloutOpener[2]) calloutLines.push(calloutOpener[2]);
      let j = i + 1;
      while (j < lines.length && lines[j].startsWith('>')) {
        calloutLines.push(lines[j].replace(/^>\s?/, ''));
        j++;
      }
      const calloutStyles = {
        important: 'bg-primary/[0.05] dark:bg-primary/[0.12] text-foreground',
        warning: 'bg-warning/[0.05] dark:bg-warning/[0.12] text-foreground',
        note: 'bg-muted/20 dark:bg-muted/40 text-foreground',
      };
      const calloutLabel = { important: 'Important', warning: 'Warning', note: 'Note' };
      nodes.push(
        <div key={key++} className={`my-2 px-3 py-2 rounded text-[12px] [overflow-wrap:anywhere] ${calloutStyles[type]}`}>
          <span className="font-semibold text-[10px] uppercase tracking-wider block mb-0.5 opacity-70">
            {calloutLabel[type]}
          </span>
          <span className="leading-relaxed">{inline(calloutLines.join(' '))}</span>
        </div>
      );
      i = j;
      continue;
    }

    // Heading — inline markdown applies here too (the guide prompt
    // encourages backticked symbols/file names, including in headings).
    // Any level from # to ###### reads as the card's one sub-heading style:
    // agents write ## as often as ###, and the card has its own title.
    const heading = HEADING.exec(line);
    if (heading) {
      nodes.push(
        <h3 key={key++} className="text-[12px] font-semibold text-foreground mt-3 mb-1 [overflow-wrap:anywhere]">
          {inline(heading[1])}
        </h3>
      );
      i++;
      continue;
    }

    // Table (GFM): header row, delimiter row, then `|` rows until a line that
    // isn't one. Short rows are padded, long rows cut to the header's width.
    if (startsTable(lines, i)) {
      const header = tableCells(line);
      const align = tableCells(lines[i + 1]).map((d) =>
        d.startsWith(':') && d.endsWith(':') ? 'center' : d.endsWith(':') ? 'right' : 'left',
      ) as Array<'left' | 'center' | 'right'>;
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length && lines[j].trimStart().startsWith('|')) {
        const cells = tableCells(lines[j]);
        rows.push(header.map((_, ci) => cells[ci] ?? ''));
        j++;
      }
      nodes.push(
        <div key={key++} className="my-2 overflow-x-auto">
          <table className={`w-full border-collapse text-[12px] ${bodyText}`}>
            <thead>
              <tr>
                {header.map((h, ci) => (
                  <th key={ci} style={{ textAlign: align[ci] }} className="border-b border-border px-2 py-1 font-semibold text-foreground [overflow-wrap:break-word]">
                    {inline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-border/50 last:border-b-0">
                  {r.map((c, ci) => (
                    <td key={ci} style={{ textAlign: align[ci] }} className="px-2 py-1 align-top leading-relaxed [overflow-wrap:anywhere]">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      i = j;
      continue;
    }

    // Bullet list
    if (line.match(/^[-*] /)) {
      const bullets: string[] = [line.slice(2)];
      let j = i + 1;
      while (j < lines.length && lines[j].match(/^[-*] /)) {
        bullets.push(lines[j].slice(2));
        j++;
      }
      nodes.push(
        <ul key={key++} className="my-1.5 space-y-0.5 pl-4">
          {bullets.map((b, bi) => (
            <li key={bi} className={`text-[13px] ${bodyText} list-disc leading-relaxed [overflow-wrap:anywhere]`}>
              {inline(b)}
            </li>
          ))}
        </ul>
      );
      i = j;
      continue;
    }

    // Paragraph — collect until blank line or block element
    const paraLines: string[] = [line];
    let j = i + 1;
    while (
      j < lines.length &&
      lines[j].trim() &&
      !HEADING.test(lines[j]) &&
      !lines[j].match(/^[-*] /) &&
      !lines[j].match(/^>\s*\[!/) &&
      !lines[j].trimStart().startsWith('```') &&
      !startsTable(lines, j)
    ) {
      paraLines.push(lines[j]);
      j++;
    }
    nodes.push(
      <p key={key++} className={`text-[13px] ${bodyText} leading-relaxed [overflow-wrap:anywhere]`}>
        {inline(paraLines.join(' '))}
      </p>
    );
    i = j;
  }

  return nodes;
}
