import React from 'react';

interface LisaMarkdownProps {
  text: string;
}

function renderInline(content: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Matches **bold**, `code`, or *italic*
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push(content.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[var(--ms-text-primary)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="px-1.5 py-0.5 rounded bg-cyan-500/12 text-cyan-700 dark:text-cyan-300 font-mono text-[0.82em]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
    idx += 1;
  }

  if (lastIndex < content.length) {
    parts.push(content.slice(lastIndex));
  }
  return parts;
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(trimmed);
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

export const LisaMarkdown: React.FC<LisaMarkdownProps> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="border-[var(--ms-glass-edge)] my-3" />);
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2.5 overflow-x-auto rounded-lg border border-[var(--ms-glass-edge)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-cyan-500/10 border-b border-[var(--ms-glass-edge)]">
                {headers.map((h, hi) => (
                  <th
                    key={`th-${hi}`}
                    className="px-3 py-2 font-semibold text-[var(--ms-text-primary)] whitespace-nowrap"
                  >
                    {renderInline(h, `th-${i}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ms-glass-edge)]">
              {rows.map((row, ri) => (
                <tr key={`tr-${ri}`} className="hover:bg-slate-500/5">
                  {headers.map((_, ci) => (
                    <td
                      key={`td-${ci}`}
                      className="px-3 py-1.5 text-[var(--ms-text-secondary)] tabular-nums"
                    >
                      {renderInline(row[ci] ?? '', `td-${i}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2];
      const cls =
        level === 1
          ? 'text-base font-bold text-[var(--ms-text-primary)] mt-3 mb-1.5'
          : level === 2
          ? 'text-sm font-bold text-[var(--ms-text-primary)] mt-3 mb-1'
          : 'text-xs font-semibold uppercase tracking-wide text-cyan-700 dark:text-cyan-300 mt-2.5 mb-1';
      blocks.push(
        <div key={`h-${i}`} className={cls}>
          {renderInline(content, `h-${i}`)}
        </div>
      );
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className="border-l-2 border-cyan-500/70 pl-3 py-0.5 my-2 text-[var(--ms-text-secondary)] italic text-xs"
        >
          {quoteLines.map((ql, qi) => (
            <p key={`bql-${qi}`}>{renderInline(ql, `bq-${i}-${qi}`)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Bullet list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 my-1.5 space-y-1 text-[var(--ms-text-secondary)]">
          {items.map((item, ii) => (
            <li key={`li-${ii}`} className="leading-relaxed">
              {renderInline(item, `ul-${i}-${ii}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 my-1.5 space-y-1 text-[var(--ms-text-secondary)]">
          {items.map((item, ii) => (
            <li key={`oli-${ii}`} className="leading-relaxed">
              {renderInline(item, `ol-${i}-${ii}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Regular paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+\.\s+|>\s?|-{3,}|\*{3,})/.test(lines[i].trim()) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${i}`} className="leading-relaxed my-1.5 text-[var(--ms-text-secondary)]">
          {renderInline(paraLines.join(' '), `p-${i}`)}
        </p>
      );
    }
  }

  return <div className="text-[13px] space-y-0.5 break-words">{blocks}</div>;
};
