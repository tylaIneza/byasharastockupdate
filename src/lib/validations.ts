import { z } from "zod";

// "ctn"/"carton"/"cartons" is reserved — it's the automatic label the system
// already shows for a whole, untouched carton. Letting a product's own Unit
// field be set to that word is exactly what caused pieces to render as
// confusing text like "500 ctn" (looks like "500 cartons" but means 500
// loose pieces). The Unit field must describe a single PIECE instead.
const RESERVED_CARTON_WORDS = new Set(["ctn", "carton", "cartons"]);

export const productSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(255),
    sku: z
      .string()
      .trim()
      .min(1, "SKU is required")
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, "SKU may only contain letters, numbers, dots, dashes and underscores"),
    categoryId: z.string().trim().min(1).nullable().optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    supplierId: z.string().trim().min(1).nullable().optional(),
    unit: z.string().trim().min(1).max(32).default("pcs"),
    imageUrl: z.string().trim().max(500).nullable().optional(),
    minStockLevel: z.coerce.number().int().min(0).default(0),
    maxStockLevel: z.coerce.number().int().min(0).nullable().optional(),
    status: z.enum(["ACTIVE", "DISCONTINUED"]).default("ACTIVE"),
    trackingMode: z.enum(["PIECE", "CARTON"]).default("PIECE"),
  })
  .refine((data) => !RESERVED_CARTON_WORDS.has(data.unit.trim().toLowerCase()), {
    message: '"ctn" is reserved for whole cartons — set Unit to what a single piece is called instead, e.g. "pcs" or "bottles".',
    path: ["unit"],
  });

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().max(2000).nullable().optional(),
});

export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(255),
  contactPerson: z.string().trim().max(255).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional().or(z.literal("")),
  phone: z.string().trim().max(50).nullable().optional(),
  address: z.string().trim().max(2000).nullable().optional(),
});

const cartonEntrySchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("SAME"),
      cartonCount: z.coerce.number().int().positive("Enter how many cartons"),
      piecesPerCarton: z.coerce.number().int().positive("Enter pieces per carton"),
    }),
    z.object({
      mode: z.literal("DIFFERENT"),
      cartonQuantities: z
        .array(z.coerce.number().int().positive("Every carton needs a quantity greater than zero"))
        .min(1, "Add at least one carton"),
    }),
  ]);

export const stockInItemSchema = z
  .object({
    productId: z.string().trim().min(1),
    quantity: z.coerce.number().int().positive().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    cartonEntry: cartonEntrySchema.optional(),
  })
  .refine((data) => data.quantity !== undefined || data.cartonEntry !== undefined, {
    message: "Enter a quantity or carton details",
    path: ["quantity"],
  });

export const stockInSchema = z.object({
  supplierId: z.string().trim().min(1).nullable().optional(),
  invoiceNumber: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(stockInItemSchema).min(1, "At least one product is required"),
});

const cartonOutSchema = z
  .discriminatedUnion("unit", [
    z.object({
      unit: z.literal("CARTON"),
      lotIds: z.array(z.string().trim().min(1)).min(1, "Select at least one carton"),
    }),
    z.object({
      unit: z.literal("PIECE"),
      pieceQuantity: z.coerce.number().int().positive("Quantity must be greater than zero"),
    }),
  ]);

export const stockOutItemSchema = z
  .object({
    productId: z.string().trim().min(1),
    quantity: z.coerce.number().int().positive().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    cartonOut: cartonOutSchema.optional(),
  })
  .refine((data) => data.quantity !== undefined || data.cartonOut !== undefined, {
    message: "Enter a quantity or select cartons",
    path: ["quantity"],
  });

export const stockOutSchema = z.object({
  reason: z.string().trim().min(1, "Reason is required").max(500),
  supervisorId: z.string().trim().min(1, "Supervisor is required"),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(stockOutItemSchema).min(1, "At least one product is required"),
});

export const adjustmentSchema = z.object({
  productId: z.string().trim().min(1),
  adjustmentType: z.enum([
    "STOCK_IN",
    "STOCK_OUT",
    "DAMAGED",
    "LOST",
    "EXPIRED",
    "CORRECTION",
    "RETURN",
    "TRANSFER",
    "OTHER",
  ]),
  direction: z.enum(["INCREASE", "DECREASE"]),
  quantity: z.coerce.number().int().positive("Quantity must be greater than zero"),
  reason: z.string().trim().min(1, "Reason is required").max(1000),
  supervisorId: z.string().trim().min(1).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  rejectionReason: z.string().trim().max(1000).nullable().optional(),
});

export const rolePermissionUpdateSchema = z.object({
  role: z.enum(["ADMIN", "MANAGER", "SUPERVISOR", "STAFF"]),
  canManageUsers: z.boolean(),
  canManageProducts: z.boolean(),
  canManageCategories: z.boolean(),
  canManageSuppliers: z.boolean(),
  canReceiveStock: z.boolean(),
  canRequestStockOut: z.boolean(),
  canStockOutDirectly: z.boolean(),
  canApproveStockOut: z.boolean(),
  canCreateAdjustments: z.boolean(),
  canApproveAdjustments: z.boolean(),
  canViewReports: z.boolean(),
  canViewAuditLogs: z.boolean(),
  canManageSettings: z.boolean(),
});

export const userCreateSchema = z.object({
  name: z.string().trim().min(1).max(255),
  email: z.string().trim().email().max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(255),
  role: z.enum(["ADMIN", "MANAGER", "SUPERVISOR", "STAFF"]),
  receiveStockNotifications: z.boolean().default(true),
  otpEnabled: z.boolean().default(false),
});

export const emailReportSchema = z.object({
  to: z.string().trim().email("Enter a valid email address"),
  reportTitle: z.string().trim().min(1).max(200),
  filename: z
    .string()
    .trim()
    .min(1)
    .max(150)
    .regex(/^[A-Za-z0-9._-]+\.pdf$/, "Invalid filename"),
  pdfBase64: z.string().min(1),
});

export const userUpdateSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  role: z.enum(["ADMIN", "MANAGER", "SUPERVISOR", "STAFF"]).optional(),
  isActive: z.boolean().optional(),
  receiveStockNotifications: z.boolean().optional(),
  password: z.string().min(8).max(255).optional(),
  otpEnabled: z.boolean().optional(),
});
