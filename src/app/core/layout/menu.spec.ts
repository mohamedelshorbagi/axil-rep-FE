import { MENU, visibleMenu } from './menu';

describe('visibleMenu', () => {
  const has = (granted: string[]) => (p: string) => granted.includes(p);
  const routes = (granted: string[]) => visibleMenu(MENU, has(granted)).map((i) => i.route);

  it('shows only the dashboard to a user with no admin permissions', () => {
    expect(routes([])).toEqual(['/dashboard']);
  });

  it('shows each admin entry only to the holder of its permission', () => {
    expect(routes(['users.manage'])).toEqual(['/dashboard', '/admin/users']);
    expect(routes(['audit.view', 'modules.manage'])).toEqual(['/dashboard', '/admin/modules', '/admin/audit']);
  });

  it('shows everything to a user with every permission', () => {
    expect(routes(['users.manage', 'roles.manage', 'modules.manage', 'audit.view']).length).toBe(MENU.length);
  });
});
