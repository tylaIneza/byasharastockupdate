import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DEFAULT_PERMISSIONS: Record<Role, Record<string, boolean>> = {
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

async function main() {
  console.log("Seeding role permissions...");
  for (const role of Object.values(Role)) {
    await prisma.rolePermission.upsert({
      where: { role },
      create: { role, ...DEFAULT_PERMISSIONS[role] },
      update: {},
    });
  }

  console.log("Seeding system settings...");
  await prisma.systemSetting.upsert({
    where: { key: "company_name" },
    create: { key: "company_name", value: process.env.COMPANY_NAME || "Your Company" },
    update: {},
  });

  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@example.com";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin@12345";

  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    console.log(`Creating default admin user: ${adminEmail}`);
    const hashed = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        name: "System Administrator",
        email: adminEmail,
        password: hashed,
        role: "ADMIN",
        isActive: true,
        receiveStockNotifications: true,
      },
    });
    console.log(`Admin login -> email: ${adminEmail} | password: ${adminPassword}`);
  } else {
    console.log("Admin user already exists, skipping.");
  }

  console.log("Seeding a starter category...");
  await prisma.category.upsert({
    where: { name: "General" },
    create: { name: "General", description: "Default category" },
    update: {},
  });

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
