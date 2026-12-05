import { useState, useMemo, useRef } from 'react';
import { Printer, Search, Check, X, SlidersHorizontal, Tag, Barcode } from 'lucide-react';
import { getAllInventoryProducts } from '@/repositories/productRepository';
import { getMobiles } from '@/data/mobilesData';
import { getComputers } from '@/data/computersData';
import { getDevices } from '@/data/devicesData';
import { useInventoryData } from '@/hooks/useInventoryData';
import { STORAGE_KEYS } from '@/config';
import { useSettings } from '@/contexts/SettingsContext';
import { BarcodeSVG } from '@/components/BarcodeSVG';
import { printHtml } from '@/lib/printHtml';
import { useToast } from '@/hooks/use-toast';
import {
    barcodePaperFromSettings,
    barcodePaperProfile,
    barcodePrintCss,
    type BarcodePaper,
} from '@/domain/barcodeLabels';

/* ─── Unified print item ─── */
interface PrintItem {
    id: string;
    name: string;
    barcode: string;
    price?: number;
    category: string;
    source: string;
}

/* ─── Print label (A4 or measured thermal-roll width) ─── */
function PrintLabel({ name, barcode, price, category, copies, companyName, widthCm = 6, heightCm = 3 }: {
    name: string; barcode: string; price?: number;
    category?: string; copies: number; companyName: string; widthCm?: number; heightCm?: number;
}) {
    const compact = widthCm < 6;
    return (
        <>
            {Array.from({ length: copies }).map((_, ci) => (
                <div key={ci} style={{
                    width: `${widthCm}cm`, height: `${heightCm}cm`, minWidth: 0, border: '1px solid #000', borderRadius: '4px',
                    padding: '4px 6px', display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'space-between',
                    fontFamily: 'Arial, sans-serif', pageBreakInside: 'avoid', overflow: 'hidden',
                    boxSizing: 'border-box', backgroundColor: '#fff', color: '#000',
                }}>
                    <div style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'space-between', gap: '4px', overflow: 'hidden', fontSize: compact ? '6px' : '7px', fontWeight: 'bold' }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{companyName}</span>
                        {category && <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#555' }}>{category}</span>}
                    </div>
                    <div style={{ width: '100%', minWidth: 0, fontSize: compact ? '8px' : '9px', fontWeight: 'bold', textAlign: 'center', lineHeight: 1.2, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {name}
                    </div>
                    <InlineSVGBarcode value={barcode} width={compact ? 110 : 140} height={compact ? 24 : 28} />
                    <div style={{ width: '100%', minWidth: 0, display: 'flex', justifyContent: 'space-between', gap: '4px', overflow: 'hidden', fontSize: compact ? '6px' : '7px' }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontFamily: 'monospace' }}>{barcode}</span>
                        {price !== undefined && <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 'bold', color: '#c00' }}>{price.toLocaleString('ar-EG')} ج.م</span>}
                    </div>
                </div>
            ))}
        </>
    );
}

/* ─── Inline SVG barcode ─── */
function InlineSVGBarcode({ value, width = 140, height = 28 }: { value: string; width?: number; height?: number }) {
    // Real CODE128 barcode (scannable by POS scanners), not a decorative pattern.
    return <BarcodeSVG value={value} width={width} height={height} />;
}

/* ─── Main page ─── */
export default function BarcodePrintPage() {
    const { settings } = useSettings();

    // Aggregate all inventory sources — reactive so new products appear without a reload.
    const allItems = useInventoryData<PrintItem[]>(() => {
        const items: PrintItem[] = [];
        const seenIds = new Set<string>();

        // 1. Main inventory products (have dedicated barcode field)
        getAllInventoryProducts().filter(p => p.barcode).forEach(p => {
            seenIds.add(p.id);
            items.push({
                id: p.id,
                name: p.name,
                barcode: p.barcode,
                price: p.sellingPrice,
                category: p.category || 'عام',
                source: 'مخزون',
            });
        });

        // 2. Mobiles — name = "name color storage" (skip ones already listed from the main inventory)
        getMobiles().filter(m => !seenIds.has(m.id)).forEach(m => {
            const label = [m.name, m.color, m.storage].filter(Boolean).join(' ').trim();
            items.push({
                id: `mob-${m.id}`,
                name: label || 'موبايل',
                barcode: m.barcode?.trim() || `GX-M-${m.id.slice(-8).toUpperCase()}`,
                price: m.salePrice || undefined,
                category: 'موبيلات',
                source: 'موبيلات',
            });
        });

        // 3. Computers — fields: name, model, salePrice
        getComputers().filter(c => !seenIds.has(c.id)).forEach(c => {
            const label = [c.name, c.model].filter(Boolean).join(' ').trim();
            items.push({
                id: `comp-${c.id}`,
                name: label || 'كمبيوتر',
                barcode: c.barcode?.trim() || `GX-C-${c.id.slice(-8).toUpperCase()}`,
                price: c.salePrice || undefined,
                category: 'كمبيوتر',
                source: 'كمبيوتر',
            });
        });

        // 4. Devices — fields: name, model, salePrice
        getDevices().filter(d => !seenIds.has(d.id)).forEach(d => {
            const label = [d.name, d.model].filter(Boolean).join(' ').trim();
            items.push({
                id: `dev-${d.id}`,
                name: label || 'جهاز',
                barcode: d.barcode?.trim() || `GX-D-${d.id.slice(-8).toUpperCase()}`,
                price: d.salePrice || undefined,
                category: 'أجهزة',
                source: 'أجهزة',
            });
        });

        return items;
    }, [
        STORAGE_KEYS.PRODUCTS,
        STORAGE_KEYS.MOBILES,
        STORAGE_KEYS.MOBILE_ACCESSORIES,
        STORAGE_KEYS.MOBILE_SPARE_PARTS,
        STORAGE_KEYS.COMPUTERS,
        STORAGE_KEYS.COMPUTER_ACCESSORIES,
        STORAGE_KEYS.COMPUTER_SPARE_PARTS,
        STORAGE_KEYS.DEVICES,
        STORAGE_KEYS.DEVICE_ACCESSORIES,
        STORAGE_KEYS.DEVICE_SPARE_PARTS,
    ]);

    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [copies, setCopies] = useState<Record<string, number>>({});
    const [labelsPerRow, setLabelsPerRow] = useState(3);
    const [paper, setPaper] = useState<BarcodePaper>(() => barcodePaperFromSettings(settings));
    const [showPrice, setShowPrice] = useState(true);
    const [sourceFilter, setSourceFilter] = useState('الكل');
    const printRef = useRef<HTMLDivElement>(null);
    const { toast } = useToast();

    const filtered = useMemo(() =>
        allItems.filter(p =>
            (sourceFilter === 'الكل' || p.source === sourceFilter) &&
            (p.name.toLowerCase().includes(search.toLowerCase()) ||
                p.barcode.toLowerCase().includes(search.toLowerCase()) ||
                p.category.toLowerCase().includes(search.toLowerCase()))
        ), [allItems, search, sourceFilter]
    );

    const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) { n.delete(id); } else { n.add(id); } return n; });
    const selectAll = () => setSelected(new Set(filtered.map(p => p.id)));
    const clearAll = () => setSelected(new Set());
    const getCopies = (id: string) => copies[id] ?? 1;
    const setCopy = (id: string, n: number) => setCopies(c => ({ ...c, [id]: Math.max(1, n) }));

    const selectedItems = allItems.filter(p => selected.has(p.id));
    const totalLabels = selectedItems.reduce((s, p) => s + getCopies(p.id), 0);
    const sources = ['الكل', ...Array.from(new Set(allItems.map(p => p.source)))];
    const paperProfile = useMemo(() => barcodePaperProfile(paper, labelsPerRow), [paper, labelsPerRow]);

    const sourceColors: Record<string, string> = {
        'مخزون': 'bg-blue-500/10 text-blue-400',
        'موبيلات': 'bg-cyan-500/10 text-cyan-400',
        'كمبيوتر': 'bg-indigo-500/10 text-indigo-400',
        'أجهزة': 'bg-amber-500/10 text-amber-400',
    };

    const handlePrint = () => {
        if (selected.size === 0) {
            toast({
                title: 'مفيش تسميات محددة',
                description: 'اختار منتج واحد على الأقل (أو اضغط "تحديد الكل") قبل الطباعة',
                variant: 'destructive',
            });
            return;
        }
        const content = printRef.current;
        if (!content) return;
        const style = barcodePrintCss(paperProfile);
        const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>طباعة الباركود</title><style>${style}</style></head><body><div class="grid">${content.innerHTML}</div></body></html>`;
        // Hidden-iframe printing keeps working when popups are blocked.
        printHtml(html, { title: 'طباعة الباركود', width: 900, height: 700 });
    };

    return (
        <div className="space-y-5 animate-fade-in" dir="rtl">
            {/* Header */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                        <Barcode className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-foreground">طباعة الباركود</h1>
                        <p className="text-xs text-muted-foreground">{allItems.length} منتج • {totalLabels} تسمية محددة</p>
                    </div>
                </div>
                <button
                    onClick={handlePrint}
                    className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 transition-all shadow-lg shadow-primary/20"
                >
                    <Printer className="h-4 w-4" />
                    طباعة {totalLabels > 0 ? `(${totalLabels} تسمية)` : ''}
                </button>
            </div>

            {/* Options */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/50 bg-card/80 backdrop-blur-sm p-3 shadow-soft">
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">مقاس الورق:</span>
                    {(['a4', '58', '80'] as const).map(value => (
                        <button key={value} onClick={() => setPaper(value)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${paper === value ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                            {value === 'a4' ? 'A4' : `${value} مم`}
                        </button>
                    ))}
                </div>
                <div className="h-5 w-px bg-border" />
                <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">في الصف:</span>
                    {paper === 'a4' ? [2, 3, 4].map(n => (
                        <button key={n} onClick={() => setLabelsPerRow(n)}
                            className={`h-7 w-7 rounded-lg text-xs font-bold transition-all ${labelsPerRow === n ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                            {n}
                        </button>
                    )) : <span className="text-xs font-semibold text-foreground">1 (لفة)</span>}
                </div>
                <div className="h-5 w-px bg-border" />
                <label className="flex items-center gap-2 cursor-pointer text-xs text-foreground">
                    <input type="checkbox" checked={showPrice} onChange={e => setShowPrice(e.target.checked)} className="accent-primary" />
                    إظهار السعر
                </label>
                <div className="h-5 w-px bg-border" />
                <div className="flex items-center gap-1 flex-wrap">
                    {sources.map(s => (
                        <button key={s} onClick={() => setSourceFilter(s)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-all ${sourceFilter === s ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                            {s}
                        </button>
                    ))}
                </div>
            </div>

            {/* Search + bulk actions */}
            <div className="flex gap-3 flex-wrap">
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input value={search} onChange={e => setSearch(e.target.value)}
                        placeholder="بحث بالاسم أو الباركود أو الفئة..."
                        className="w-full rounded-xl border border-border/50 bg-card/80 pr-11 pl-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/30" />
                </div>
                <button onClick={selectAll} className="rounded-xl border border-border/50 bg-card/80 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/50 transition-colors flex items-center gap-2">
                    <Check className="h-4 w-4 text-primary" /> تحديد الكل
                </button>
                <button onClick={clearAll} className="rounded-xl border border-border/50 bg-card/80 px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/50 transition-colors flex items-center gap-2">
                    <X className="h-4 w-4 text-muted-foreground" /> إلغاء
                </button>
            </div>

            {/* Grid */}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.length === 0 ? (
                    <div className="col-span-3 py-12 text-center text-muted-foreground">لا توجد منتجات</div>
                ) : filtered.map(p => {
                    const isSel = selected.has(p.id);
                    return (
                        <div key={p.id} onClick={() => toggle(p.id)}
                            className={`relative flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-all ${isSel ? 'border-primary/50 bg-primary/5 shadow-md shadow-primary/10' : 'border-border/50 bg-card/80 hover:border-primary/30 hover:bg-muted/30'}`}>
                            <div className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-all ${isSel ? 'border-primary bg-primary' : 'border-border'}`}>
                                {isSel && <Check className="h-3 w-3 text-primary-foreground" />}
                            </div>
                            <div className="bg-white rounded-lg p-1.5 border border-border/30">
                                <InlineSVGBarcode value={p.barcode} width={90} height={22} />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-foreground truncate">{p.name}</p>
                                <p className="text-[10px] text-muted-foreground font-mono truncate">{p.barcode}</p>
                                <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                    <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-semibold ${sourceColors[p.source] || 'bg-primary/10 text-primary'}`}>
                                        {p.source}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5 rounded-md bg-muted/50 px-1.5 py-0.5 text-[9px] text-muted-foreground">
                                        <Tag className="h-2.5 w-2.5" />{p.category}
                                    </span>
                                    {p.price !== undefined && (
                                        <span className="text-[10px] text-muted-foreground">{p.price.toLocaleString('ar-EG')} ج.م</span>
                                    )}
                                </div>
                            </div>
                            {isSel && (
                                <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                    <button onClick={() => setCopy(p.id, getCopies(p.id) - 1)} className="h-6 w-6 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-bold flex items-center justify-center">−</button>
                                    <span className="min-w-[1.5rem] text-center text-xs font-bold text-foreground">{getCopies(p.id)}</span>
                                    <button onClick={() => setCopy(p.id, getCopies(p.id) + 1)} className="h-6 w-6 rounded-md bg-muted hover:bg-muted/80 text-foreground text-xs font-bold flex items-center justify-center">+</button>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Hidden print source */}
            <div ref={printRef} style={{ display: 'none' }}>
                {selectedItems.map(p => (
                    <PrintLabel key={p.id} name={p.name} barcode={p.barcode}
                        price={showPrice ? p.price : undefined} category={p.category}
                        copies={getCopies(p.id)} companyName={settings.companyName || 'GX GLEAMEX'}
                        widthCm={paperProfile.labelWidthMm / 10} heightCm={paperProfile.labelHeightMm / 10} />
                ))}
            </div>
        </div>
    );
}
