import { HierarchyMember } from '../../../core/admin/admin.api';

export type TreeKind = 'medical' | 'sales';

/** Top to bottom. Each role reports to the level above it; the server enforces the same table. */
export const PARENT_ROLE: Readonly<Record<string, string>> = {
  bu_manager: 'admin',
  area_manager: 'bu_manager',
  district_manager: 'area_manager',
  medical_rep: 'district_manager',
  sales_manager: 'admin',
  sales_supervisor: 'sales_manager',
  tele_sales: 'sales_supervisor',
  sales_rep: 'sales_supervisor',
};

export const TREE_ROLES: Readonly<Record<TreeKind, readonly string[]>> = {
  medical: ['bu_manager', 'area_manager', 'district_manager', 'medical_rep'],
  sales: ['sales_manager', 'sales_supervisor', 'tele_sales', 'sales_rep'],
};

export interface TreeNode {
  member: HierarchyMember;
  /** Nodes are keyed by path, so someone holding two roles can appear twice without clashing. */
  children: TreeNode[];
}

export interface Tree {
  /** Admins with everyone correctly linked below them. */
  roots: TreeNode[];
  /** People with no manager, or one at the wrong level, each with their own team below. */
  unplaced: TreeNode[];
}

/** True when the manager holds the role one level above any of the member's roles. */
export function fits(member: HierarchyMember, manager: HierarchyMember): boolean {
  return member.roles.some((r) => r in PARENT_ROLE && manager.roles.includes(PARENT_ROLE[r]));
}

export function eligibleManagers(member: HierarchyMember, all: readonly HierarchyMember[]): HierarchyMember[] {
  return all.filter((m) => m.id !== member.id && m.isActive && fits(member, m));
}

export function buildTree(kind: TreeKind, all: readonly HierarchyMember[]): Tree {
  const byId = new Map(all.map((m) => [m.id, m]));
  const roles = TREE_ROLES[kind];
  const inTree = all.filter((m) => m.roles.some((r) => roles.includes(r)));
  const managerOf = (m: HierarchyMember) => (m.managerId ? byId.get(m.managerId) : undefined);
  const linkedHere = (m: HierarchyMember, manager: HierarchyMember) =>
    m.roles.some((r) => roles.includes(r) && manager.roles.includes(PARENT_ROLE[r]));

  // `seen` stops older data with a reporting loop from recursing for ever
  const node = (member: HierarchyMember, seen: ReadonlySet<string>): TreeNode => ({
    member,
    children: inTree
      .filter((c) => c.managerId === member.id && !seen.has(c.id) && linkedHere(c, member))
      .map((c) => node(c, new Set([...seen, c.id]))),
  });

  return {
    roots: all.filter((m) => m.roles.includes('admin')).map((m) => node(m, new Set([m.id]))),
    unplaced: inTree
      .filter((m) => {
        const manager = managerOf(m);
        // someone who also works in the other tree and reports there is not missing a manager
        return !m.roles.includes('admin') && !(manager && fits(m, manager));
      })
      .map((m) => node(m, new Set([m.id]))),
  };
}
