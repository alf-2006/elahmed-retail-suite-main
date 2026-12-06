import { describe, expect, it } from 'vitest';

import { splitGuideLines } from '@/components/help/guideParser';

describe('GuideDocument line ending compatibility', () => {
  it('normalizes CRLF content before parsing headings, checkboxes and links', () => {
    const checklistLines = Array.from({ length: 21 }, (_, index) => `- [ ] بند التحقق ${index + 1}`);
    const crlf = [
      '# قائمة فحص اليوم الأول',
      ...checklistLines,
      '[التالي: كتيب التدريب](shopkeeper-handbook.md)',
      '[الأسئلة الشائعة](faq-troubleshooting.md#common-issues)',
    ].join('\r\n');

    const lines = splitGuideLines(crlf);

    expect(lines).toEqual([
      '# قائمة فحص اليوم الأول',
      ...checklistLines,
      '[التالي: كتيب التدريب](shopkeeper-handbook.md)',
      '[الأسئلة الشائعة](faq-troubleshooting.md#common-issues)',
    ]);
    expect(lines.some(line => /^#{1,6}\s+قائمة فحص اليوم الأول$/.test(line))).toBe(true);
    expect(lines.filter(line => line.startsWith('- [ ] '))).toHaveLength(21);
    expect(lines.some(line => /\[التالي: كتيب التدريب\]\(shopkeeper-handbook\.md\)/.test(line))).toBe(true);
    expect(lines.some(line => /\[الأسئلة الشائعة\]\(faq-troubleshooting\.md#common-issues\)/.test(line))).toBe(true);
    expect(lines.every(line => !line.endsWith('\r'))).toBe(true);
  });

  it('accepts lone CR files as well as LF files', () => {
    expect(splitGuideLines('## عنوان\r- [ ] بند\r> ملاحظة')).toEqual([
      '## عنوان',
      '- [ ] بند',
      '> ملاحظة',
    ]);
  });
});
