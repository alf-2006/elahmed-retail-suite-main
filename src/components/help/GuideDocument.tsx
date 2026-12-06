import { Fragment, useEffect } from 'react';
import index from '../../../docs/guide/README.md?raw';
import handbook from '../../../docs/guide/shopkeeper-handbook.md?raw';
import faq from '../../../docs/guide/faq-troubleshooting.md?raw';
import checklist from '../../../docs/guide/first-day-checklist.md?raw';
import { splitGuideLines } from './guideParser';

const documents: Record<string, string> = {
  'README.md': index,
  'shopkeeper-handbook.md': handbook,
  'faq-troubleshooting.md': faq,
  'first-day-checklist.md': checklist,
};
const slug = (text: string) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-');

/** Render the trusted, bundled cashier Markdown subset; never inject HTML. */
export default function GuideDocument({ file, fragment, onNavigate }: {
  file: string;
  fragment?: string;
  onNavigate: (file: string, fragment?: string) => void;
}) {
  useEffect(() => {
    if (fragment) document.getElementById(`guide-${fragment}`)?.scrollIntoView?.();
  }, [file, fragment]);
  const inline = (text: string) => text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      const [target, anchor] = link[2].split('#');
      const nextFile = target || file;
      if (documents[nextFile]) return <a key={i} href={`#guide-${anchor || 'document'}`} className="text-primary underline" onClick={event => { event.preventDefault(); onNavigate(nextFile, anchor); }}>{link[1]}</a>;
      return <Fragment key={i}>{link[1]}</Fragment>;
    }
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <Fragment key={i}>{part}</Fragment>;
  });
  return (
    <article id="guide-document" data-testid="guide-document" dir="rtl" className="space-y-3 rounded-2xl border border-border bg-card p-5 text-sm leading-7">
      {splitGuideLines(documents[file] || index).map((line, i) => {
        if (!line.trim()) return null;
        if (line === '---') return <hr key={i} />;
        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        if (heading) {
          const Tag = heading[1].length <= 2 ? 'h2' : 'h3';
          return <Tag key={i} id={`guide-${slug(heading[2])}`} className="font-black text-lg pt-2">{inline(heading[2])}</Tag>;
        }
        if (line.startsWith('- [ ] ')) return <label key={`${file}-${i}`} className="flex items-start gap-2"><input type="checkbox" className="mt-2" /><span>{inline(line.slice(6))}</span></label>;
        if (line.startsWith('> ')) return <p key={i} className="border-r-4 border-primary/40 pr-3 text-muted-foreground">{inline(line.slice(2))}</p>;
        return <p key={i}>{inline(line)}</p>;
      })}
    </article>
  );
}
