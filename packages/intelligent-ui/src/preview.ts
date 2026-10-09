import type { PluginTheme } from '@howaboua/howcode-sdk/plugins'
import type { Source } from './contracts.js'

const previewPolicy =
  "default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"

/** A parent policy governs the author frame's navigations even after its own document changes. */
export function protectedPreviewHtml(authorHtml: string) {
  const escaped = authorHtml
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${previewPolicy}"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{width:100%;height:100%;border:0}</style><iframe id="visualise-author-frame" sandbox="allow-scripts" srcdoc="${escaped}"></iframe>`
}

export function themeCss(theme: PluginTheme) {
  return `:root{${Object.entries(theme.cssVars)
    .map(([key, value]) => `${key}:${value}`)
    .join(
      ';',
    )};color-scheme:${theme.colorScheme}}body{margin:0;color:var(--text);background:var(--bg);font-family:system-ui,sans-serif}`
}

/** Author files are separate resources so diagnostics never refer to injected bootstrap lines. */
export function previewHtml(source: Source, theme: PluginTheme) {
  const cssUrl = `data:text/css;charset=utf-8,${encodeURIComponent(`${source.css}\n/*# sourceURL=visualise/style.css */`)}`
  const jsUrl = `data:application/javascript;charset=utf-8,${encodeURIComponent(`${source.js}\n//# sourceURL=visualise/script.js`)}`
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${previewPolicy}"><style>${themeCss(theme)}</style><link rel="stylesheet" href="${cssUrl}">`
  const script = `<script src="${jsUrl}"></script>`
  // Full documents and body fragments are both ordinary HTML. Keep author lines unchanged.
  return `<!doctype html>${head}\n${source.html}\n${script}`
}
