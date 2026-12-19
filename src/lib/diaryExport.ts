import type { DiaryEntry, DiaryImage } from '../types';
import { latexToHtml } from './math';
import { diaryFontFamily } from './diaryFonts';

const esc = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const FONT_STACKS: Record<string, string> = {
  sans: "'Manrope', 'Segoe UI', system-ui, sans-serif",
  serif: "'Fraunces', Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SFMono-Regular', Consolas, monospace",
  hand: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive",
};

const FONT_CSS: Record<string, string> = {
  sans: "'Manrope', 'Segoe UI', system-ui, sans-serif",
  serif: "'Fraunces', Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SFMono-Regular', Consolas, monospace",
  hand: "'Segoe Script', 'Bradley Hand', 'Comic Sans MS', cursive",
};

function inlineMd(text: string, images?: DiaryImage[]): string {
  const pieces: string[] = [];
  const regex = /(\[\[font:[^|\]]+\|[^\]]+\]\]|\$\$[^$]+\$\$|\$[^$\n]+\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text))) {
    if (match.index > last) pieces.push(esc(text.slice(last, match.index)));
    const token = match[0];
    if (token.startsWith('[[font:')) {
      const fm = /^\[\[font:([^|\]]+)\|([^\]]+)\]\]$/.exec(token);
      pieces.push(fm ? `<span style="font-family:${esc(diaryFontFamily(fm[1].trim())).replace(/"/g, '&quot;')}">${esc(fm[2])}</span>` : esc(token));
    } else if (token.startsWith('$$')) pieces.push(`<span class="latex-block">${latexToHtml(token.slice(2, -2))}</span>`);
    else if (token.startsWith('$')) pieces.push(`<span class="latex-inline">${latexToHtml(token.slice(1, -1))}</span>`);
    else if (token.startsWith('**')) pieces.push(`<strong>${esc(token.slice(2, -2))}</strong>`);
    else if (token.startsWith('`')) pieces.push(`<code>${esc(token.slice(1, -1))}</code>`);
    else if (token.startsWith('![')) {
      const m = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(token);
      if (!m) {
        pieces.push(esc(token));
      } else {
        const src = m[2].startsWith('tempo-img:') ? images?.find((img) => img.id === m[2].slice('tempo-img:'.length))?.dataUrl : m[2];
        pieces.push(src ? `<img src="${src}" alt="${esc(m[1])}" />` : '');
      }
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      pieces.push(m ? `<a href="${m[2]}">${esc(m[1])}</a>` : esc(token));
    } else pieces.push(`<em>${esc(token.slice(1, -1))}</em>`);
    last = match.index + token.length;
  }
  if (last < text.length) pieces.push(esc(text.slice(last)));
  return pieces.join('');
}

export function diaryMarkdownToHtml(text: string, images?: DiaryImage[]): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith('$$')) {
      const first = line.trim().slice(2);
      if (first.endsWith('$$') && first.length >= 2) {
        out.push(`<div class="latex-block">${latexToHtml(first.slice(0, -2))}</div>`);
        i++;
        continue;
      }
      const math: string[] = [first];
      i++;
      while (i < lines.length && !lines[i].trim().endsWith('$$')) math.push(lines[i++]);
      if (i < lines.length) math.push(lines[i++].trim().replace(/\$\$$/, ''));
      out.push(`<div class="latex-block">${latexToHtml(math.join(' '))}</div>`);
      continue;
    }
    if (line.trim().startsWith('```')) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inlineMd(heading[2], images)}</h${level}>`);
      i++;
      continue;
    }
    if (/^---+\s*$/.test(line.trim())) {
      out.push('<hr />');
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote>${inlineMd(quote.join(' '), images)}</blockquote>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      out.push(`<ul>${items.map((item) => {
        const task = /^\[([ xX])\]\s+(.*)$/.exec(item);
        if (task) return `<li class="md-task"><span class="md-check ${task[1].toLowerCase() === 'x' ? 'is-done' : ''}">${task[1].toLowerCase() === 'x' ? '✓' : ''}</span>${inlineMd(task[2], images)}</li>`;
        return `<li>${inlineMd(item, images)}</li>`;
      }).join('')}</ul>`);
      continue;
    }
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      out.push(`<ol>${items.map((item) => `<li>${inlineMd(item, images)}</li>`).join('')}</ol>`);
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
    out.push(`<p>${inlineMd(para.join(' '), images)}</p>`);
  }
  return out.join('\n');
}

const ENTRY_STYLE_CSS: Record<string, string> = {
  plain: 'background: transparent; padding: 4px 0;',
  card: 'background: #fffdf8; padding: 28px 32px; border-radius: 18px; box-shadow: 0 10px 30px rgba(22,28,52,.09); border: 1px solid #ece5d8;',
  lined: 'background: repeating-linear-gradient(#fffdf8, #fffdf8 31px, #e7e0d2 32px); padding: 20px 26px; border-radius: 12px; border: 1px solid #ece5d8; line-height: 32px;',
  sticker: 'background: #fffdf8; padding: 26px 30px; border-radius: 20px; border: 2px dashed var(--entry-color, #4f6ef7); box-shadow: 6px 6px 0 color-mix(in srgb, var(--entry-color, #4f6ef7) 24%, transparent);',
};

const LATEX_CSS = `
.latex-inline, .latex-block { font-family: 'Cambria Math', 'STIX Two Math', 'Times New Roman', serif; }
.latex-block { display: block; text-align: center; margin: 14px 0; font-size: 1.2em; }
.m-frac { display: inline-flex; flex-direction: column; vertical-align: middle; text-align: center; margin: 0 .18em; line-height: 1.15; }
.m-frac .m-num { border-bottom: 1px solid currentColor; padding: 0 .22em .06em; }
.m-frac .m-den { padding: .06em .22em 0; }
.m-sqrt .m-radicand { border-top: 1px solid currentColor; padding: 0 .12em; }
.m-root { font-size: .68em; margin-right: -.22em; }
.m-big { font-size: 1.25em; }
.m-text { font-family: inherit; font-style: normal; }
.m-group { display: inline; }
.m-matrix { display: inline-grid; }
sup, sub { font-size: .7em; }
`;

function entryBody(entry: DiaryEntry): string {
  const inlineIds = new Set<string>();
  for (const m of entry.content.matchAll(/tempo-img:([^)\s]+)/g)) inlineIds.add(m[1]);
  const extraImages = entry.images.filter((img) => !inlineIds.has(img.id));
  const images = extraImages.length > 0
    ? `<div class="entry-images">${extraImages.map((img) => `<figure><img src="${img.dataUrl}" alt="${esc(img.name)}" /></figure>`).join('')}</div>`
    : '';
  const drawing = entry.drawing ? `<div class="entry-drawing"><img src="${entry.drawing}" alt="Diary drawing" /></div>` : '';
  const fontStack = entry.customFont ? `'${entry.customFont}', ${FONT_STACKS[entry.font] ?? FONT_STACKS.sans}` : (FONT_STACKS[entry.font] ?? FONT_STACKS.sans);
  const background = entry.background ? `background-image:url(${entry.background}); background-size:cover; background-position:center;` : '';
  return `<article class="entry style-${entry.style}" style="--entry-color:${entry.color}; font-family:${fontStack}; font-size:${entry.fontSize ?? 17}px; color:${entry.color === '#ffffff' ? '#1b2033' : entry.color}; ${ENTRY_STYLE_CSS[entry.style] ?? ''} ${background}">
  <header class="entry-head">
    <span class="entry-date">${esc(entry.date)}</span>
    ${entry.title ? `<h2 class="entry-title">${esc(entry.title)}</h2>` : ''}
  </header>
  <div class="entry-content">${diaryMarkdownToHtml(entry.content, entry.images)}</div>
  ${drawing}
  ${images}
</article>`;
}

export function buildDiaryHtml(entries: DiaryEntry[]): string {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const body = sorted.length === 0
    ? '<p class="empty">No diary entries yet.</p>'
    : sorted.map(entryBody).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Tempo diary</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 40px 18px 64px; background: #f2f4f9; color: #1b2033; font-family: ${FONT_CSS.sans}; line-height: 1.65; }
  main { max-width: 820px; margin: 0 auto; display: flex; flex-direction: column; gap: 28px; }
  .diary-head { text-align: center; margin-bottom: 6px; }
  .diary-head h1 { font-family: ${FONT_CSS.serif}; font-size: 34px; margin: 0 0 4px; letter-spacing: -.02em; }
  .diary-head span { color: #6b7388; font-size: 13px; }
  .entry { font-size: 17px; overflow-wrap: anywhere; }
  .entry-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 10px; flex-wrap: wrap; }
  .entry-date { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; opacity: .65; font-family: ${FONT_CSS.sans}; }
  .entry-title { margin: 0; font-size: 1.5em; letter-spacing: -.01em; }
  .entry-content h1 { font-size: 1.45em; margin: .6em 0 .3em; }
  .entry-content h2 { font-size: 1.25em; margin: .6em 0 .3em; }
  .entry-content h3 { font-size: 1.1em; margin: .6em 0 .3em; }
  .entry-content p { margin: .55em 0; }
  .entry-content blockquote { margin: .7em 0; padding: 4px 14px; border-left: 3px solid var(--entry-color); opacity: .82; font-style: italic; }
  .entry-content code { font-family: ${FONT_CSS.mono}; background: rgba(0,0,0,.06); padding: 1px 5px; border-radius: 5px; font-size: .9em; }
  .entry-content pre { background: #171b2c; color: #eef1fa; padding: 14px 16px; border-radius: 12px; overflow-x: auto; }
  .entry-content pre code { background: none; padding: 0; color: inherit; }
  .entry-content ul, .entry-content ol { padding-left: 1.4em; margin: .5em 0; }
  .md-task { list-style: none; margin-left: -1.2em; }
  .md-check { display: inline-grid; place-items: center; width: 15px; height: 15px; border: 1.5px solid currentColor; border-radius: 4px; margin-right: 6px; font-size: 10px; vertical-align: -2px; }
  .md-check.is-done { background: var(--entry-color); color: #fff; border-color: var(--entry-color); }
  .entry-content a { color: #3a55d9; }
  .entry-content img, .entry-images img { max-width: 100%; border-radius: 12px; display: block; }
  .entry-images { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; margin-top: 14px; }
  .entry-images figure { margin: 0; }
  .entry-drawing { margin-top: 14px; }
  .entry-drawing img { width: 100%; border-radius: 12px; display: block; }
  .entry-images figcaption { font-size: 11px; opacity: .6; margin-top: 4px; }
  .empty { text-align: center; color: #6b7388; }
  ${LATEX_CSS}
</style>
</head>
<body>
<main>
  <div class="diary-head"><h1>Tempo diary</h1><span>Exported ${new Date().toISOString().slice(0, 10)} · ${sorted.length} ${sorted.length === 1 ? 'entry' : 'entries'}</span></div>
  ${body}
</main>
</body>
</html>`;
}

export function buildDiaryMarkdown(entries: DiaryEntry[]): string {
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const chunks = sorted.map((entry) => {
    const images = entry.images.map((img) => `![${img.name}](${img.dataUrl})`).join('\n\n');
    const drawing = entry.drawing ? `![Diary drawing](${entry.drawing})` : '';
    return [
      `# ${entry.title || 'Untitled entry'}`,
      '',
      `_${entry.date} · font: ${entry.customFont || entry.font} · style: ${entry.style} · color: ${entry.color}_`,
      '',
      entry.content.trim(),
      drawing ? `\n${drawing}` : '',
      images ? `\n${images}` : '',
    ].filter((part, idx) => part !== '' || idx === 1).join('\n');
  });
  const head = `<!-- Tempo diary export · ${new Date().toISOString().slice(0, 10)} · ${sorted.length} ${sorted.length === 1 ? 'entry' : 'entries'} -->`;
  return [head, ...chunks].join('\n\n---\n\n') + '\n';
}
