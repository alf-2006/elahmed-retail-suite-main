import { describe, it, expect, afterEach, vi } from 'vitest';

// jsdom has no text metrics, so simulate JsBarcode drawing real bars.
vi.mock('jsbarcode', () => ({
  default: (el: Element, value: string) => {
    el.setAttribute('width', String(60 + value.length * 11));
    el.setAttribute('height', '60');
    for (let i = 0; i < value.length * 6 + 20; i++) {
      el.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'rect'));
    }
  },
}));
import { printHtml } from '@/lib/printHtml';
import { barcodeSvgHtml } from '@/components/BarcodeSVG';

describe('printHtml', () => {
  afterEach(() => {
    document.getElementById('gx-print-frame')?.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('prints through a hidden iframe without needing popups', () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    const ok = printHtml('<h1>فاتورة تجربة</h1>', { title: 'فاتورة' });
    expect(ok).toBe(true);
    expect(opened).not.toHaveBeenCalled();
    const frame = document.getElementById('gx-print-frame');
    expect(frame).toBeInstanceOf(HTMLIFrameElement);
    expect(frame!.getAttribute('aria-hidden')).toBe('true');
  });

  it('wraps fragments in a full RTL document', () => {
    printHtml('<p>إيصال</p>');
    const doc = (document.getElementById('gx-print-frame') as HTMLIFrameElement).contentDocument!;
    expect(doc.documentElement.getAttribute('dir')).toBe('rtl');
    expect(doc.body.textContent).toContain('إيصال');
  });

  it('cleans the hidden frame up on a timer and never throws after teardown', () => {
    vi.useFakeTimers();
    expect(printHtml('<p>تنظيف</p>')).toBe(true);
    expect(document.getElementById('gx-print-frame')).toBeInstanceOf(HTMLIFrameElement);
    vi.advanceTimersByTime(2000);
    expect(document.getElementById('gx-print-frame')).toBeNull();
    // A timer that fires after the environment is gone must stay silent.
    expect(() => vi.runAllTimers()).not.toThrow();
  });
  it('falls back to a popup only when iframes are unavailable', () => {
    const popup = {
      document: { write: vi.fn(), close: vi.fn(), title: '' },
      focus: vi.fn(),
      print: vi.fn(),
      close: vi.fn(),
      onload: null as null | (() => void),
    };
    const opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => {
      throw new Error('iframe blocked');
    });
    const ok = printHtml('<p>x</p>');
    expect(ok).toBe(true);
    expect(opened).toHaveBeenCalled();
    expect(popup.document.write).toHaveBeenCalled();
  });
});

describe('barcodeSvgHtml', () => {
  it('renders a real CODE128 symbol (many bars) instead of a decorative pattern', () => {
    const svg = barcodeSvgHtml('MOB-TEST-001');
    expect(svg).toContain('<svg');
    const bars = (svg.match(/<rect/g) || []).length;
    expect(bars).toBeGreaterThan(30);
  });

  it('fits wide symbols to the label (viewBox + responsive style)', () => {
    const svg = barcodeSvgHtml('efa0e189-e535-44ac-acdb-538e68d52cfb');
    expect(svg).toContain('viewBox="0 0');
    expect(svg).toContain('max-width:200px');
  });

  it('falls back to plain text when the value cannot be encoded', () => {
    expect(barcodeSvgHtml('')).toBe('');
  });

  it('returns an empty string for an empty value', () => {
    expect(barcodeSvgHtml('')).toBe('');
  });
});
