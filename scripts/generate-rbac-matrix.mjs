import fs from 'node:fs';
import path from 'node:path';

const sourcePath = path.resolve('src/rbac/routeAccess.ts');
const outputPath = path.resolve(process.argv[2] ?? 'proof/RBAC/rbac-matrix.csv');
const source = fs.readFileSync(sourcePath, 'utf8');
const rows = [...source.matchAll(/\{ path: '([^']+)', page: '([^']+)', guard: '([^']+)'([^}]*)\}/g)].map((match) => {
  const [, route, page, guard, tail] = match;
  const permission = tail.match(/permission: '([^']+)'/)?.[1] ?? '';
  const redirectTo = tail.match(/redirectTo: '([^']+)'/)?.[1] ?? '';
  const note = tail.match(/note: '([^']+)'/)?.[1] ?? '';
  return { route, page, guard, permission, redirectTo, note };
});

if (rows.length === 0) throw new Error(`No route entries found in ${sourcePath}`);

const csvCell = (value) => `"${String(value).replaceAll('"', '""')}"`;
const uiValue = (row, role) => {
  if (row.guard === 'permission') return role === 'owner' ? 'allow' : `conditional:${row.permission}`;
  if (row.guard === 'owner') return role === 'owner' ? 'allow' : 'deny';
  if (row.guard === 'auth-only') return 'allow-if-authenticated';
  if (row.guard === 'redirect') return `redirect:${row.redirectTo}; target permission conditional`;
  return 'public';
};
const apiValue = (row, role) => {
  if (!['permission', 'owner'].includes(row.guard)) return 'not-page-mapped';
  if (role === 'owner' || role === 'admin') return 'API role grants RBAC permission checks';
  return 'API role permission set; no page-key equivalence';
};

const header = [
  'route', 'documented_page', 'ui_guard', 'ui_required_permission', 'redirect_target',
  'ui_owner', 'ui_user_custom', 'ui_super_admin', 'ui_admin', 'ui_employee',
  'api_owner', 'api_admin', 'api_manager', 'api_employee', 'api_viewer',
  'backend_coverage', 'notes',
];
const lines = [header.map(csvCell).join(',')];
for (const row of rows) {
  const values = [
    row.route, row.page, row.guard, row.permission, row.redirectTo,
    uiValue(row, 'owner'), uiValue(row, 'user'), uiValue(row, 'super_admin'),
    uiValue(row, 'admin'), uiValue(row, 'employee'),
    apiValue(row, 'owner'), apiValue(row, 'admin'), apiValue(row, 'manager'),
    apiValue(row, 'employee'), apiValue(row, 'viewer'),
    'Backend API RBAC is separate from UI route guards; see Arabic report.', row.note,
  ];
  lines.push(values.map(csvCell).join(','));
}

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');
console.log(`Wrote ${rows.length} route rows to ${outputPath}`);
