import type { AuthUser, UserRoleName } from "../types/auth";

export const VALID_ROLES: readonly UserRoleName[] = [
  "STUDENT",
  "COORDINATOR",
  "ADMIN",
  "SUPER_ADMIN",
] as const;

export const ROLE_ROUTES: Record<UserRoleName, string> = {
  STUDENT: "/student",
  COORDINATOR: "/coordinator",
  ADMIN: "/admin",
  SUPER_ADMIN: "/super-admin",
};

export interface RoleMeta {
  role: UserRoleName;
  label: string;
  workspaceTitle: string;
  description: string;
  route: string;
}

export const ROLE_META: Record<UserRoleName, RoleMeta> = {
  STUDENT: {
    role: "STUDENT",
    label: "Student",
    workspaceTitle: "Student Workspace",
    description: "View your teams, fixtures, and personal match history.",
    route: "/student",
  },
  COORDINATOR: {
    role: "COORDINATOR",
    label: "Coordinator",
    workspaceTitle: "Coordinator Workspace",
    description: "Manage assigned sports, matches, and live scoring.",
    route: "/coordinator",
  },
  ADMIN: {
    role: "ADMIN",
    label: "University Admin",
    workspaceTitle: "University Admin Workspace",
    description: "Oversee university tournaments, sports, and coordinators.",
    route: "/admin",
  },
  SUPER_ADMIN: {
    role: "SUPER_ADMIN",
    label: "Platform Admin",
    workspaceTitle: "Platform Admin Workspace",
    description: "Manage universities and platform-wide administration.",
    route: "/super-admin",
  },
};

export function isValidRole(role: string): role is UserRoleName {
  return (VALID_ROLES as readonly string[]).includes(role);
}

export function getValidRoles(roles: readonly string[] | undefined): UserRoleName[] {
  if (!Array.isArray(roles)) return [];
  const unique = new Set<UserRoleName>();
  for (const role of roles) {
    if (isValidRole(role)) {
      unique.add(role);
    }
  }
  return Array.from(unique);
}

export function getRoleForPath(pathname: string): UserRoleName | null {
  for (const role of VALID_ROLES) {
    const route = ROLE_ROUTES[role];
    if (pathname === route || pathname.startsWith(`${route}/`)) {
      return role;
    }
  }
  return null;
}

export function canAccessPath(roles: readonly string[], pathname: string): boolean {
  const requiredRole = getRoleForPath(pathname);
  if (!requiredRole) return true;
  return roles.includes(requiredRole);
}

export const ROLE_PRIORITY: readonly UserRoleName[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "COORDINATOR",
  "STUDENT",
] as const;

export function getPrimaryRole(
  roles: readonly string[] | undefined,
): UserRoleName | null {
  const validRoles = getValidRoles(roles);
  return ROLE_PRIORITY.find((role) => validRoles.includes(role)) ?? null;
}


export function getPostAuthRedirect(
  user: AuthUser,
  _activeRole: UserRoleName | null,
  fromPath?: string,
): string | null {
  const validRoles = getValidRoles(user.roles);
  if (validRoles.length === 0) return null;

  if (
    fromPath &&
    fromPath !== "/login" &&
    fromPath !== "/register" &&
    fromPath !== "/select-role" &&
    canAccessPath(validRoles, fromPath)
  ) {
    return fromPath;
  }

  const primaryRole = getPrimaryRole(validRoles);
  return primaryRole ? ROLE_ROUTES[primaryRole] : null;
}
