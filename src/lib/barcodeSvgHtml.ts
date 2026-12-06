import JsBarcode from 'jsbarcode';

/** Standalone SVG markup for printing outside React. */
export function barcodeSvgHtml(value: string, opts: { height?: number; showValue?: boolean } = {}): string {
    const { height = 60, showValue = true } = opts;
    if (!value) return '';
    const holder = document.createElement('div');
    holder.style.position = 'fixed';
    holder.style.left = '-10000px';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    holder.appendChild(svg);
    document.body.appendChild(holder);
    try {
        JsBarcode(svg, value, {
            format: 'CODE128',
            width: 1.6,
            height,
            displayValue: showValue,
            fontSize: 12,
            margin: 4,
            background: '#ffffff',
            lineColor: '#000000',
        });
        const w = Number(svg.getAttribute('width'));
        const h = Number(svg.getAttribute('height'));
        if (w && h) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        svg.setAttribute('style', 'width:100%;max-width:200px;height:auto;display:block;margin:0 auto');
        return holder.innerHTML;
    } catch {
        return `<div style="font-family:monospace;font-size:12px">${value}</div>`;
    } finally {
        holder.remove();
    }
}
