/** A small LaTeX-to-HTML renderer for diary equations. It covers common school and college notation. */

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ',
  varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈',
  equiv: '≡', sim: '∼', simeq: '≃', propto: '∝', to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐',
  leftrightarrow: '↔', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔', infty: '∞', partial: '∂', nabla: '∇', forall: '∀',
  exists: '∃', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩',
  emptyset: '∅', varnothing: '∅', sum: '∑', prod: '∏', int: '∫', oint: '∮', lim: 'lim', sin: 'sin', cos: 'cos', tan: 'tan',
  cot: 'cot', sec: 'sec', csc: 'csc', log: 'log', ln: 'ln', exp: 'exp', deg: '°', angle: '∠', perp: '⊥', parallel: '∥',
  ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱', quad: ' ', qquad: '  ', ',': ' ', ';': ' ', ':': ' ', '!': '',
  left: '', right: '', displaystyle: '', limits: '', '\\': '\n', '%': '%', '$': '$', '#': '#', '&': '&', '_': '_', '{': '{', '}': '}',
  hat: '^', bar: '¯', vec: '→', overline: '¯', therefore: '∴', because: '∵', langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉',
  lfloor: '⌊', rfloor: '⌋', star: '⋆', ast: '∗', circ: '∘', bot: '⊥', top: '⊤', oplus: '⊕', otimes: '⊗',
};

const BIG_OPERATORS = new Set(['sum', 'prod', 'int', 'oint', 'lim']);

interface Parsed {
  html: string;
  next: number;
}

const skipSpaces = (src: string, i: number): number => {
  while (i < src.length && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n')) i++;
  return i;
};

function readGroupRaw(src: string, i: number): { text: string; next: number } {
  i = skipSpaces(src, i);
  if (src[i] !== '{') return { text: src[i] ?? '', next: Math.min(src.length, i + 1) };
  let depth = 0;
  let j = i;
  for (; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}') {
      depth--;
      if (depth === 0) break;
    }
  }
  return { text: src.slice(i + 1, j), next: Math.min(src.length, j + 1) };
}

function parseArg(src: string, i: number): Parsed {
  i = skipSpaces(src, i);
  if (i >= src.length) return { html: '', next: i };
  if (src[i] === '{') {
    const inner = parseSeq(src, i + 1, true);
    return { html: `<span class="m-group">${inner.html}</span>`, next: inner.next };
  }
  if (src[i] === '\\') {
    let j = i + 1;
    let name = '';
    if (/[a-zA-Z]/.test(src[j] ?? '')) {
      while (j < src.length && /[a-zA-Z]/.test(src[j])) name += src[j++];
    } else {
      name = src[j] ?? '';
      j += 1;
    }
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
      const a = parseArg(src, j);
      const b = parseArg(src, a.next);
      return { html: fracHtml(a.html, b.html), next: b.next };
    }
    if (name === 'sqrt') {
      const a = parseArg(src, j);
      return { html: `<span class="m-sqrt">√<span class="m-radicand">${a.html}</span></span>`, next: a.next };
    }
    const sym = SYMBOLS[name];
    if (sym !== undefined) {
      const cls = BIG_OPERATORS.has(name) ? ' class="m-big"' : '';
      return { html: `<span${cls}>${escapeHtml(sym)}</span>`, next: j };
    }
    return { html: escapeHtml(name), next: j };
  }
  return { html: escapeHtml(src[i]), next: i + 1 };
}

const fracHtml = (num: string, den: string): string =>
  `<span class="m-frac"><span class="m-num">${num}</span><span class="m-den">${den}</span></span>`;

function parseSeq(src: string, start: number, stopAtBrace: boolean): Parsed {
  let out = '';
  let i = start;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '}' && stopAtBrace) return { html: out, next: i + 1 };
    if (ch === '\\') {
      let j = i + 1;
      let name = '';
      if (/[a-zA-Z]/.test(src[j] ?? '')) {
        while (j < src.length && /[a-zA-Z]/.test(src[j])) name += src[j++];
      } else {
        name = src[j] ?? '';
        j += 1;
      }
      i = j;
      if (name === 'frac' || name === 'dfrac' || name === 'tfrac') {
        i = skipSpaces(src, i);
        const a = parseArg(src, i);
        const b = parseArg(src, a.next);
        out += fracHtml(a.html, b.html);
        i = b.next;
        continue;
      }
      if (name === 'sqrt') {
        i = skipSpaces(src, i);
        let index = '';
        if (src[i] === '[') {
          const close = src.indexOf(']', i);
          if (close > i) {
            index = parseSeq(src.slice(i + 1, close), 0, false).html;
            i = close + 1;
          }
        }
        const a = parseArg(src, i);
        out += `<span class="m-sqrt">${index ? `<sup class="m-root">${index}</sup>` : ''}√<span class="m-radicand">${a.html}</span></span>`;
        i = a.next;
        continue;
      }
      if (name === 'text' || name === 'mathrm' || name === 'operatorname' || name === 'textbf' || name === 'textit') {
        const raw = readGroupRaw(src, i);
        const safe = escapeHtml(raw.text);
        out += name === 'textbf' ? `<strong>${safe}</strong>` : name === 'textit' ? `<em>${safe}</em>` : `<span class="m-text">${safe}</span>`;
        i = raw.next;
        continue;
      }
      if (name === 'hat' || name === 'bar' || name === 'vec' || name === 'overline') {
        const a = parseArg(src, i);
        out += `<span class="m-accent">${a.html}</span>${escapeHtml(SYMBOLS[name])}`;
        i = a.next;
        continue;
      }
      if (name === 'left' || name === 'right') {
        i = skipSpaces(src, i);
        if (src[i] === '\\') {
          const a = parseArg(src, i);
          out += `<span class="m-delim">${a.html}</span>`;
          i = a.next;
        } else if (src[i] === '.') {
          i += 1;
        } else if (i < src.length) {
          out += `<span class="m-delim">${escapeHtml(src[i])}</span>`;
          i += 1;
        }
        continue;
      }
      if (name === 'begin' || name === 'end') {
        const raw = readGroupRaw(src, i);
        i = raw.next;
        if (name === 'begin' && /matrix|cases|aligned|array/.test(raw.text)) out += '<span class="m-matrix">';
        else if (name === 'end' && /matrix|cases|aligned|array/.test(raw.text)) out += '</span>';
        continue;
      }
      if (name === '\\') {
        out += '<br/>';
        continue;
      }
      const sym = SYMBOLS[name];
      if (sym !== undefined) {
        if (name === 'quad' || name === 'qquad' || name === ',' || name === ';' || name === ':' || name === '!') {
          out += sym;
        } else if (sym === '') {
          // spacing / style commands produce nothing
        } else {
          const cls = BIG_OPERATORS.has(name) ? ' class="m-big"' : '';
          out += `<span${cls}>${escapeHtml(sym)}</span>`;
        }
      } else {
        out += escapeHtml(name);
      }
      continue;
    }
    if (ch === '^' || ch === '_') {
      const a = parseArg(src, i + 1);
      out += ch === '^' ? `<sup>${a.html}</sup>` : `<sub>${a.html}</sub>`;
      i = a.next;
      continue;
    }
    if (ch === '{') {
      const inner = parseSeq(src, i + 1, true);
      out += `<span class="m-group">${inner.html}</span>`;
      i = inner.next;
      continue;
    }
    if (ch === '~') {
      out += ' ';
      i += 1;
      continue;
    }
    if (ch === '&') {
      out += ' ';
      i += 1;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      out += ' ';
      i += 1;
      continue;
    }
    out += escapeHtml(ch);
    i += 1;
  }
  return { html: out, next: i };
}

export function latexToHtml(tex: string): string {
  const clean = tex.trim();
  if (!clean) return '';
  return parseSeq(clean, 0, false).html;
}

export function Latex({ tex, block = false }: { tex: string; block?: boolean }) {
  return (
    <span
      className={block ? 'latex-block' : 'latex-inline'}
      dangerouslySetInnerHTML={{ __html: latexToHtml(tex) }}
    />
  );
}
