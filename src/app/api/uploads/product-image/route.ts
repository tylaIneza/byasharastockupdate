import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { requireUser } from "@/lib/session";
import { requirePermission } from "@/lib/permissions";
import { ValidationError } from "@/lib/errors";
import { apiError } from "@/lib/api-utils";

const MAX_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "products");

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    await requirePermission(user.role, "canManageProducts");

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ValidationError("No image file provided.");
    }
    if (file.size === 0) {
      throw new ValidationError("The selected file is empty.");
    }
    if (file.size > MAX_BYTES) {
      throw new ValidationError("Image must be 5MB or smaller.");
    }
    const ext = ALLOWED_TYPES[file.type];
    if (!ext) {
      throw new ValidationError("Only JPEG, PNG, or WebP images are allowed.");
    }

    await mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${randomUUID()}.${ext}`;
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(path.join(UPLOAD_DIR, filename), buffer);

    return NextResponse.json({ url: `/uploads/products/${filename}` });
  } catch (err) {
    return apiError(err);
  }
}
