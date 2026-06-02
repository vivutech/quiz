/**
 * KaTeX render helpers shared giữa editor (input) và renderer (output).
 *
 * Tách riêng để code-split — chỉ load KaTeX khi cần thực sự render math.
 */

import katex from 'katex';
import 'katex/dist/katex.min.css';

/**
 * Render LaTeX → HTML string (đã được KaTeX escape) sẵn sàng để
 * `dangerouslySetInnerHTML`. Trả về fallback text nếu KaTeX fail.
 *
 * displayMode=true → block math (centered, larger), false → inline.
 */
export function renderMathHtml(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      errorColor: '#dc2626',
      output: 'html',
    });
  } catch (e) {
    // KaTeX throws khi syntax sai + throwOnError=true. Set false (above) thì
    // không throw nhưng vẫn safe-guard ở đây cho edge case lib bug.
    const safe = latex.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] ?? c);
    return `<span style="color:#dc2626" title="KaTeX error">[ ${safe} ]</span>`;
  }
}
