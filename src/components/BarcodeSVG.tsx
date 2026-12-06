import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface BarcodeSVGProps {
    value: string;
    width?: number;
    height?: number;
    /** Draw the human-readable value under the bars. */
    showValue?: boolean;
}

/**
 * Real CODE128 barcode rendered with JsBarcode — scannable by laser and
 * camera scanners. (The previous implementation drew a decorative pattern
 * that no scanner could read.)
 */
export function BarcodeSVG({ value, width = 140, height = 36, showValue = true }: BarcodeSVGProps) {
    const ref = useRef<SVGSVGElement>(null);

    useEffect(() => {
        const svg = ref.current;
        if (!svg) return;
        svg.innerHTML = '';
        if (!value) return;
        // Approximate module width so the symbol fits the requested width.
        const modules = value.length * 11 + 35;
        const barWidth = Math.max(1, Math.min(2.5, (width - 4) / modules));
        try {
            JsBarcode(svg, value, {
                format: 'CODE128',
                width: barWidth,
                height: Math.max(height - (showValue ? 12 : 2), 8),
                displayValue: showValue,
                fontSize: 9,
                textMargin: 1,
                margin: 2,
                background: '#ffffff',
                lineColor: '#000000',
            });
            // Scale the symbol down when it is wider than the label.
            const w = Number(svg.getAttribute('width')) || width;
            const h = Number(svg.getAttribute('height')) || height;
            svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        } catch {
            svg.innerHTML = '';
        }
    }, [value, width, height, showValue]);

    if (!value) return null;

    return (
        <div className="inline-flex flex-col items-center gap-0.5">
            <svg
                ref={ref}
                width={width}
                height={height}
                data-barcode={value}
                aria-label={`باركود ${value}`}
                className="block"
                style={{ width: '100%', maxWidth: width, height: 'auto' }}
            />
        </div>
    );
}
