// ============================================================
// ELAHMED RETAIL OS — Reliable HTML printing
// Prints via a hidden iframe so it keeps working when popups
// are blocked (desktop Electron, in-app browsers, kiosks…).
// Falls back to window.open() only if the iframe path fails.
// ============================================================

export interface PrintHtmlOptions {
  /** Document title used by the print dialog. */
  title?: string;
  /** Optional popup size for the fallback path. */
  width?: number;
  height?: number;
  /** Extra styles injected after the document body (optional). */
  extraCss?: string;
}

const IFRAME_ID = 'gx-print-frame';
/**
 * setTimeout that survives the page/test environment being torn down.
 * Printing schedules delayed work (frame cleanup, print trigger); in tests or
 * after a reload those timers can fire when `window`/`document` no longer exist.
 */
function safeTimeout(fn: () => void, ms: number) {
  if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return;
  window.setTimeout(() => {
    if (typeof window === 'undefined') return;
    try {
      fn();
    } catch {
      /* ignore — the document is gone, nothing left to clean up */
    }
  }, ms);
}

function removeFrame(frame: HTMLIFrameElement) {
  try {
    frame.remove();
  } catch {
    /* ignore */
  }
}

/**
 * Print an arbitrary HTML document. Returns `true` when a print dialog was
 * requested, `false` when the environment refused to print at all.
 */
export function printHtml(html: string, options: PrintHtmlOptions = {}): boolean {
  const { title, width = 800, height = 600, extraCss = '' } = options;

  // Always render a full document so `document.write` behaves consistently.
  const fullHtml = /<html[\s>]/i.test(html)
    ? html
    : `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>${
        title ?? 'طباعة'
      }</title><style>${extraCss}</style></head><body>${html}</body></html>`;

  try {
    document.getElementById(IFRAME_ID)?.remove();
    const frame = document.createElement('iframe');
    frame.id = IFRAME_ID;
    frame.setAttribute('aria-hidden', 'true');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.style.visibility = 'hidden';
    document.body.appendChild(frame);

    const win = frame.contentWindow;
    const doc = frame.contentDocument || win?.document;
    if (!win || !doc) {
      removeFrame(frame);
      return printViaPopup(fullHtml, title, width, height);
    }

    doc.open();
    doc.write(fullHtml);
    doc.close();

    const doPrint = () => {
      try {
        win.focus();
        win.print();
      } finally {
        // Give the print dialog time to grab the document before removing it.
        safeTimeout(() => removeFrame(frame), 1500);
      }
    };

    // Wait for images/fonts a bit, then print.
    if (doc.readyState === 'complete') {
      safeTimeout(doPrint, 60);
    } else {
      win.addEventListener('load', () => safeTimeout(doPrint, 60), { once: true });
      // Safety net in case the load event never fires.
      safeTimeout(() => {
        if (document.getElementById(IFRAME_ID)) doPrint();
      }, 800);
    }
    return true;
  } catch {
    return printViaPopup(fullHtml, title, width, height);
  }
}

function printViaPopup(html: string, title: string | undefined, width: number, height: number): boolean {
  try {
    const popup = window.open('', '_blank', `width=${width},height=${height}`);
    if (!popup) return false;
    popup.document.write(html);
    popup.document.close();
    if (title) popup.document.title = title;
    popup.onload = () => {
      popup.focus();
      popup.print();
      safeTimeout(() => popup.close(), 500);
    };
    return true;
  } catch {
    return false;
  }
}
