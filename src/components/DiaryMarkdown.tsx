import type { ReactNode } from 'react';
import type { DiaryImage } from '../types';
import { latexToHtml } from '../lib/math';
import { diaryFontFamily } from '../lib/diaryFonts';

/** Inline markdown + LaTeX ($...$ inline, $$...$$ block), font spans and inline images. */
function inline(text: string, keyPrefix: string, images?: DiaryImage[]): ReactNode[] {
  const nodes: ReactNode[] = [];
  const regex = /(\[\[font:[^|\]]+\|[^\]]+\]\]|\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = regex.exec(text))) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (token.startsWith('[[font:')) {
      const fm = /^\[\[font:([^|\]]+)\|([^\]]+)\]\]$/.exec(token);
      if (fm) nodes.push(<span key={key} style={{ fontFamily: diaryFontFamily(fm[1].trim()) }}>{fm[2]}</span>);
      else nodes.push(token);
    } else if (token.startsWith('$$')) {
      nodes.push(<span key={key} className="latex-block" dangerouslySetInnerHTML={{ __html: latexToHtml(token.slice(2, -2)) }} />);
    } else if (token.startsWith('$')) {
      nodes.push(<span key={key} className="latex-inline" dangerouslySetInnerHTML={{ __html: latexToHtml(token.slice(1, -1)) }} />);
    } else if (token.startsWith('**')) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('![')) {
      const m = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        const src = m[2].startsWith('tempo-img:') ? images?.find((img) => img.id === m[2].slice('tempo-img:'.length))?.dataUrl : m[2];
        if (src) nodes.push(<img key={key} src={src} alt={m[1] || 'Diary image'} className="diary-md-img" />);
        else nodes.push(<span key={key} className="diary-md-missing">[missing image]</span>);
      } else nodes.push(token);
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) nodes.push(<a key={key} href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a>);
      else nodes.push(token);
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function DiaryMarkdown({ text, images }: { text: string; images?: DiaryImage[] }) {
  if (!text.trim()) return <p className="md-empty">Nothing here yet.</p>;
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith('$$')) {
      const first = line.trim().slice(2);
      if (first.endsWith('$$') && first.length >= 2) {
        blocks.push(
          <div key={key++} className="latex-block" dangerouslySetInnerHTML={{ __html: latexToHtml(first.slice(0, -2)) }} />,
        );
        i++;
        continue;
      }
      const math: string[] = [first];
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) math.push(lines[i++]);
      if (i < lines.length) math.push(lines[i++].trim().replace(/\$\$$/, ''));
      blocks.push(<div key={key++} className="latex-block" dangerouslySetInnerHTML={{ __html: latexToHtml(math.join(' ')) }} />);
      continue;
    }
    if (line.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      blocks.push(<pre key={key++}><code>{code.join('\n')}</code></pre>);
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = inline(heading[2], `h${key}`, images);
      if (level === 1) blocks.push(<h1 key={key++}>{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={key++}>{content}</h2>);
      else blocks.push(<h3 key={key++}>{content}</h3>);
      i++;
      continue;
    }
    if (/^---+\s*$/.test(line.trim())) {
      blocks.push(<hr key={key++} />);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key++}>{inline(quote.join(' '), `q${key}`, images)}</blockquote>);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      blocks.push(
        <ul key={key++}>
          {items.map((item, idx) => {
            const task = /^\[([ xX])\]\s+(.*)$/.exec(item);
            if (task) {
              return (
                <li key={idx} className="md-task">
                  <span className={`md-check ${task[1].toLowerCase() === 'x' ? 'is-done' : ''}`}>{task[1].toLowerCase() === 'x' ? '✓' : ''}</span>
                  {inline(task[2], `lt${key}-${idx}`, images)}
                </li>
              );
            }
            return <li key={idx}>{inline(item, `l${key}-${idx}`, images)}</li>;
          })}
        </ul>,
      );
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      blocks.push(
        <ol key={key++}>
          {items.map((item, idx) => <li key={idx}>{inline(item, `o${key}-${idx}`, images)}</li>)}
        </ol>,
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s+|^>\s?|^\s*[-*]\s+|^\s*\d+\.\s+|^```|^\$\$|^---+\s*$/.test(lines[i])
    ) {
      para.push(lines[i++]);
    }
    blocks.push(<p key={key++}>{inline(para.join(' '), `p${key}`, images)}</p>);
  }

  return <div className="markdown diary-md">{blocks}</div>;
}
