type DemoLocation = Pick<Location, 'protocol' | 'pathname' | 'hash'>;

/** Match the same route used by BrowserRouter or the desktop HashRouter. */
export function isSafeDemoLocation(location: DemoLocation): boolean {
  const path = location.protocol === 'file:'
    ? location.hash.slice(1).split('?')[0]
    : location.pathname;
  return path === '/demo' || path === '/demo/';
}

/** Return to login, never request a new shop or remove existing shop data. */
export function demoExitHref(location: DemoLocation): string {
  return location.protocol === 'file:' ? '#/login' : '/login';
}

/** A hash-only navigation cannot leave the isolated entry point already mounted. */
export function exitFileDemo(location: Pick<Location, 'hash' | 'reload'>): void {
  location.hash = '/login';
  location.reload();
}
