import { Marked } from 'marked';
import hljs from 'highlight.js';
import katex from 'katex';
import DOMPurify from 'dompurify';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderLatexExpressions(markdown: string): string {
  // Protect fenced code blocks and inline code from KaTeX replacement
  const codeSegments: string[] = [];
  const shielded = markdown.replace(/(```[\s\S]*?```|`[^`\n]+`)/g, (match) => {
    const idx = codeSegments.length;
    codeSegments.push(match);
    return `@@CODE_SEG_${idx}@@`;
  });

  // Render block math $$...$$
  let processed = shielded.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false });
    } catch {
      return `<pre>${escapeHtml(expr)}</pre>`;
    }
  });

  // Render inline math $...$
  processed = processed.replace(/(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
    } catch {
      return `<code>${escapeHtml(expr)}</code>`;
    }
  });

  return processed.replace(/@@CODE_SEG_(\d+)@@/g, (_, idx) => codeSegments[Number(idx)] ?? '');
}

const markedInstance = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    code({ text, lang }: { text: string; lang?: string }) {
      const language = (lang || 'plaintext').trim().toLowerCase();
      let highlighted: string;
      try {
        if (language && hljs.getLanguage(language)) {
          highlighted = hljs.highlight(text, { language }).value;
        } else {
          highlighted = hljs.highlightAuto(text).value;
        }
      } catch {
        highlighted = escapeHtml(text);
      }

      const encodedRaw = encodeURIComponent(text);
      const displayLang = escapeHtml(language || 'code');

      return `
        <div class="my-3.5 rounded-xl overflow-hidden border border-white/[0.08] bg-[#0A0C12] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div class="flex items-center justify-between px-3.5 py-2 bg-[#121622] border-b border-white/[0.06] text-xs text-slate-400">
            <span class="font-mono font-medium text-slate-300">${displayLang}</span>
            <button
              type="button"
              data-copy-code="${encodedRaw}"
              class="tap-press inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] cursor-pointer"
              aria-label="Copy ${displayLang} code block"
            >
              Copy code
            </button>
          </div>
          <pre class="p-3.5 overflow-x-auto text-[13px] leading-relaxed font-mono"><code class="hljs language-${displayLang}">${highlighted}</code></pre>
        </div>
      `;
    },
  },
});

export function renderSafeMarkdown(rawMarkdown: string): string {
  if (!rawMarkdown) return '';
  const withMath = renderLatexExpressions(rawMarkdown);
  const rawHtml = markedInstance.parse(withMath) as string;
  return DOMPurify.sanitize(rawHtml, {
    ADD_ATTR: ['data-copy-code', 'aria-label', 'aria-hidden', 'style', 'xmlns', 'viewBox', 'd', 'fill', 'width', 'height'],
    ADD_TAGS: ['math', 'semantics', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub', 'mfrac', 'msqrt', 'annotation', 'svg', 'path', 'line'],
  });
}
