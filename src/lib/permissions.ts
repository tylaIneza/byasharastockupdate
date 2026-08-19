import "server-only";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type PermissionKey =
  | "canManageUsers"
  | "canManageProducts"
  | "canManageCategories"
  | "canManageSuppliers"
  | "canReceiveStock"
  | "canRequestStockOut"
  | "canStockOutDirectly"
  | "canApproveStockOut"
  | "canCreateAdjustments"
  | "canApproveAdjustments"
  | "canViewReports"
  | "canViewAuditLogs"
  | "canManageSettings";

export type PermissionMatrix = Record<PermissionKey, boolean>;

// Fallback used only if the role_permissions table is somehow missing a row
// (e.g. a role added after seeding). Admin always has full access regardless
// of DB state so the system can never lock itself out.
const HARD_DEFAULTS: Record<Role, PermissionMatrix> = {
  ADMIN: {
    canManageUsers: true,
    canManageProducts: true,
    canManageCategories: true,
    canManageSuppliers: true,
    canReceiveStock: true,
    canRequestStockOut: true,
    canStockOutDirectly: true,
    canApproveStockOut: true,
    canCreateAdjustments: true,
    canApproveAdjustments: true,
    canViewReports: true,
    canViewAuditLogs: true,
    canManageSettings: true,
  },
  MANAGER: {
    canManageUsers: false,
    canManageProducts: true,
    canManageCategories: true,
    canManageSuppliers: true,
    canReceiveStock: true,
    canRequestStockOut: true,
    canStockOutDirectly: true,
    canApproveStockOut: true,
    canCreateAdjustments: true,
    canApproveAdjustments: true,
    canViewReports: true,
    canViewAuditLogs: true,
    canManageSettings: false,
  },
  SUPERVISOR: {
    canManageUsers: false,
    canManageProducts: false,
    canManageCategories: false,
    canManageSuppliers: false,
    canReceiveStock: false,
    canRequestStockOut: true,
    canStockOutDirectly: false,
    canApproveStockOut: false,
    canCreateAdjustments: true,
    canApproveAdjustments: false,
    canViewReports: true,
    canViewAuditLogs: false,
    canManageSettings: false,
  },
  STAFF: {
    canManageUsers: false,
    canManageProducts: false,
    canManageCategories: false,
    canManageSuppliers: false,
    canReceiveStock: false,
    canRequestStockOut: true,
    canStockOutDirectly: false,
    canApproveStockOut: false,
    canCreateAdjustments: false,
    canApproveAdjustments: false,
    canViewReports: false,
    canViewAuditLogs: false,
    canManageSettings: false,
  },
};

let cache: { data: Record<Role, PermissionMatrix>; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

export function invalidatePermissionCache() {
  cache = null;
}

async function loadPermissionMatrix(): Promise<Record<Role, PermissionMatrix>> {
  if (cache && cache.expiresAt > Date.now()) return cache.data;

  const rows = await prisma.rolePermission.findMany();
  const result = { ...HARD_DEFAULTS } as Record<Role, PermissionMatrix>;

  for (const row of rows) {
    result[row.role] = {
      canManageUsers: row.canManageUsers,
      canManageProducts: row.canManageProducts,
      canManageCategories: row.canManageCategories,
      canManageSuppliers: row.canManageSuppliers,
      canReceiveStock: row.canReceiveStock,
      canRequestStockOut: row.canRequestStockOut,
      canStockOutDirectly: row.canStockOutDirectly,
      canApproveStockOut: row.canApproveStockOut,
      canCreateAdjustments: row.canCreateAdjustments,
      canApproveAdjustments: row.canApproveAdjustments,
      canViewReports: row.canViewReports,
      canViewAuditLogs: row.canViewAuditLogs,
      canManageSettings: row.canManageSettings,
    };
  }
  // Admin can never be stripped of full access via misconfiguration.
  result.ADMIN = HARD_DEFAULTS.ADMIN;

  cache = { data: result, expiresAt: Date.now() + CACHE_TTL_MS };
  return result;
}

export async function getPermissions(role: Role): Promise<PermissionMatrix> {
  const matrix = await loadPermissionMatrix();
  return matrix[role];
}

export async function hasPermission(role: Role, key: PermissionKey): Promise<boolean> {
  const perms = await getPermissions(role);
  return perms[key];
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export async function requirePermission(role: Role, key: PermissionKey): Promise<void> {
  const allowed = await hasPermission(role, key);
  if (!allowed) throw new ForbiddenError();
}
