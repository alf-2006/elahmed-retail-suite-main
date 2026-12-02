import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DemoPage from '@/demo/DemoPage';
import { demoExitHref, exitFileDemo, isSafeDemoLocation } from '@/demo/demoRoute';

afterEach(cleanup);

describe('demo route and honest exit', () => {
  it.each([
    ['https://example.test/demo', true],
    ['https://example.test/demo/?sample=1', true],
    ['https://example.test/login#/demo', false],
    ['https://example.test/demo-other', false],
    ['file:///training/dist/index.html#/demo', true],
    ['file:///training/dist/index.html#/demo/?sample=1', true],
    ['file:///training/dist/index.html#/login', false],
    ['file:///demo', false],
    ['file:///training/dist/index.html#/demo-other', false],
  ])('matches router semantics for %s', (url, expected) => {
    expect(isSafeDemoLocation(new URL(url))).toBe(expected);
  });

  it('returns to the existing login route on both protocols', () => {
    expect(demoExitHref(new URL('https://example.test/demo'))).toBe('/login');
    expect(demoExitHref(new URL('file:///training/dist/index.html#/demo'))).toBe('#/login');
  });

  it('reloads the isolated file entry after setting the login hash', () => {
    const location = { hash: '/demo', reload: vi.fn(() => expect(location.hash).toBe('/login')) };
    exitFileDemo(location);
    expect(location.reload).toHaveBeenCalledOnce();
  });

  it('does not promise a new shop or send new-shop instructions', () => {
    render(<DemoPage />);
    expect(screen.getByRole('link', { name: 'الخروج إلى شاشة الدخول' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('button', { name: 'بدء محل حقيقي جديد' })).not.toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('new-shop=1');
    expect(screen.getByText(/الخروج يعود للمحل الموجود ولا ينشئ/)).toBeInTheDocument();
  });
});
