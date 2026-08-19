"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { format } from "date-fns";
import { apiGet, apiPost, apiPatch, apiDelete, ApiClientError } from "@/lib/api-client";
import { formatCartonAmount } from "@/lib/carton-format";
import { useMe } from "@/lib/use-me";
import { Plus, Boxes, Package2 } from "lucide-react";
import { Button, Input, Select, Field, Textarea, Modal, Card, EmptyState, Spinner, Badge, stockStatusBadge } from "@/components/ui";

interface Category {
  id: string;
  name: string;
}
interface Supplier {
  id: string;
  name: string;
}
interface Product {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  unit: string;
  imageUrl: string | null;
  quantity: number;
  minStockLevel: number;
  maxStockLevel: number | null;
  status: "ACTIVE" | "DISCONTINUED";
  trackingMode: "PIECE" | "CARTON";
  updatedAt: string;
  category: Category | null;
  supplier: Supplier | null;
}

interface Lot {
  id: string;
  lotNumber: string;
  originalQuantity: number;
  remainingQuantity: number;
  status: "FULL" | "PARTIALLY_USED" | "EMPTY";
}

const emptyForm = {
  name: "",
  sku: "",
  categoryId: "",
  supplierId: "",
  description: "",
  unit: "pcs",
  imageUrl: null as string | null,
  minStockLevel: 0,
  maxStockLevel: "",
  status: "ACTIVE" as "ACTIVE" | "DISCONTINUED",
  trackingMode: "PIECE" as "PIECE" | "CARTON",
};

function ProductsPageInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { me } = useMe();

  const [items, setItems] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });

  const [q, setQ] = useState(searchParams.get("q") || "");
  const [stockStatus, setStockStatus] = useState(searchParams.get("stockStatus") || "");
  const [categoryId, setCategoryId] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [lotsProduct, setLotsProduct] = useState<Product | null>(null);
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [lotsLoading, setLotsLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  async function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads/product-image", { method: "POST", body: fd });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error || "Failed to upload image");
      setForm((f) => ({ ...f, imageUrl: body.url }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image");
    } finally {
      setUploadingImage(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (stockStatus) params.set("stockStatus", stockStatus);
    if (categoryId) params.set("categoryId", categoryId);
    params.set("sortBy", sortBy);
    params.set("sortDir", sortDir);
    params.set("page", String(page));
    try {
      const res = await apiGet<{ items: Product[]; pagination: typeof pagination }>(
        `/api/products?${params.toString()}`
      );
      setItems(res.items);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  }, [q, stockStatus, categoryId, sortBy, sortDir, page]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    apiGet<{ categories: Category[] }>("/api/categories").then((r) => setCategories(r.categories));
    apiGet<{ suppliers: Supplier[] }>("/api/suppliers").then((r) => setSuppliers(r.suppliers));
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      categoryId: p.category?.id || "",
      supplierId: p.supplier?.id || "",
      description: p.description || "",
      unit: p.unit,
      imageUrl: p.imageUrl || null,
      minStockLevel: p.minStockLevel,
      maxStockLevel: p.maxStockLevel?.toString() || "",
      status: p.status,
      trackingMode: p.trackingMode,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function openLots(p: Product) {
    setLotsProduct(p);
    setLots(null);
    setLotsLoading(true);
    try {
      const res = await apiGet<{ lots: Lot[] }>(`/api/products/${p.id}/lots?all=true`);
      setLots(res.lots);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load cartons");
    } finally {
      setLotsLoading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const payload = {
      name: form.name,
      sku: form.sku,
      categoryId: form.categoryId || null,
      supplierId: form.supplierId || null,
      description: form.description || null,
      unit: form.unit,
      imageUrl: form.imageUrl || null,
      minStockLevel: Number(form.minStockLevel),
      maxStockLevel: form.maxStockLevel ? Number(form.maxStockLevel) : null,
      status: form.status,
      trackingMode: form.trackingMode,
    };
    try {
      if (editing) {
        await apiPatch(`/api/products/${editing.id}`, payload);
        toast.success("Product updated");
      } else {
        await apiPost("/api/products", payload);
        toast.success("Product created");
      }
      setModalOpen(false);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save product");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(p: Product) {
    if (!confirm(`Delete "${p.name}"? This cannot be undone unless it has stock history.`)) return;
    try {
      const res = await apiDelete<{ softDeleted: boolean; message?: string }>(`/api/products/${p.id}`);
      toast.success(res.softDeleted ? res.message || "Product discontinued" : "Product deleted");
      load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : "Failed to delete product");
    }
  }

  const canManage = me?.permissions.canManageProducts;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Inventory</h1>
          <p className="text-sm text-slate-500 mt-1">{pagination.total} product(s)</p>
        </div>
        {canManage ? (
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Product
          </Button>
        ) : null}
      </div>

      <Card className="p-4">
        <div className="grid sm:grid-cols-4 gap-3">
          <Input
            placeholder="Search name, SKU, description..."
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
          />
          <Select
            value={stockStatus}
            onChange={(e) => {
              setPage(1);
              setStockStatus(e.target.value);
              router.replace(e.target.value ? `/products?stockStatus=${e.target.value}` : "/products");
            }}
          >
            <option value="">All stock statuses</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
          </Select>
          <Select
            value={categoryId}
            onChange={(e) => {
              setPage(1);
              setCategoryId(e.target.value);
            }}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [sb, sd] = e.target.value.split(":");
              setSortBy(sb);
              setSortDir(sd);
            }}
          >
            <option value="name:asc">Name (A-Z)</option>
            <option value="name:desc">Name (Z-A)</option>
            <option value="quantity:asc">Quantity (Low-High)</option>
            <option value="quantity:desc">Quantity (High-Low)</option>
            <option value="updatedAt:desc">Recently Updated</option>
          </Select>
        </div>
      </Card>

      <Card>
        {loading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Spinner className="mr-2" /> Loading...
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="No products found" description="Try adjusting your search or filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Supplier</th>
                  <th className="px-5 py-3 text-right">Current Stock</th>
                  <th className="px-5 py-3 text-right">Min Stock</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Last Updated</th>
                  {canManage ? <th className="px-5 py-3">Actions</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2.5">
                        <div className="h-9 w-9 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                          {p.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.imageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <Package2 className="h-4 w-4 text-slate-300" />
                          )}
                        </div>
                        <span className="flex items-center gap-1.5">
                          {p.name}
                          {p.trackingMode === "CARTON" ? (
                            <span title="Carton-tracked">
                              <Boxes className="h-3.5 w-3.5 text-indigo-400" />
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-slate-500">{p.sku}</td>
                    <td className="px-5 py-3 text-slate-500">{p.category?.name || "—"}</td>
                    <td className="px-5 py-3 text-slate-500">{p.supplier?.name || "—"}</td>
                    <td className="px-5 py-3 text-right font-medium">
                      {p.quantity} {p.unit}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-500">
                      {p.minStockLevel} {p.unit}
                    </td>
                    <td className="px-5 py-3">{stockStatusBadge(p.quantity, p.minStockLevel)}</td>
                    <td className="px-5 py-3 text-slate-500">{format(new Date(p.updatedAt), "d MMM yyyy")}</td>
                    {canManage ? (
                      <td className="px-5 py-3 space-x-2 whitespace-nowrap">
                        {p.trackingMode === "CARTON" ? (
                          <button onClick={() => openLots(p)} className="text-indigo-600 text-xs font-medium">
                            Cartons
                          </button>
                        ) : null}
                        <button onClick={() => openEdit(p)} className="text-indigo-600 text-xs font-medium">
                          Edit
                        </button>
                        <button onClick={() => handleDelete(p)} className="text-rose-600 text-xs font-medium">
                          Delete
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination.totalPages > 1 ? (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200">
            <p className="text-xs text-slate-500">
              Page {pagination.page} of {pagination.totalPages}
            </p>
            <div className="space-x-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Product" : "Add Product"} wide>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
              {form.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <Package2 className="h-7 w-7 text-slate-300" />
              )}
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 bg-indigo-50 rounded-lg px-3 py-1.5 cursor-pointer hover:bg-indigo-100">
                {uploadingImage ? <Spinner /> : null}
                {uploadingImage ? "Uploading..." : form.imageUrl ? "Change Photo" : "Add Photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImageSelect} disabled={uploadingImage} />
              </label>
              {form.imageUrl ? (
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, imageUrl: null }))}
                  className="block text-xs text-rose-500 hover:text-rose-600"
                >
                  Remove photo
                </button>
              ) : (
                <p className="text-xs text-slate-400">JPEG, PNG, or WebP — up to 5MB</p>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Product Name">
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="SKU / Item Code">
              <Input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </Field>
          </div>
          <Field label="Description">
            <Textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Category">
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
                <option value="">None</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Supplier">
              <Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                <option value="">None</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Unit"
              hint={
                form.trackingMode === "CARTON"
                  ? 'Label for one piece, e.g. "bottles" — not "ctn", that\'s shown automatically for whole cartons'
                  : "Label for a single piece, e.g. bottles"
              }
            >
              <Input required value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </Field>
          </div>
          <Field label="Stock Tracking" hint={form.trackingMode === "CARTON" ? "Stock-in/out will track individual cartons, each with its own piece count" : "Stock is tracked as a simple quantity"}>
            <Select
              value={form.trackingMode}
              onChange={(e) => setForm({ ...form, trackingMode: e.target.value as "PIECE" | "CARTON" })}
            >
              <option value="PIECE">Piece — simple quantity</option>
              <option value="CARTON">Carton — track individual cartons</option>
            </Select>
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Minimum Stock Level">
              <Input
                type="number"
                min={0}
                required
                value={form.minStockLevel}
                onChange={(e) => setForm({ ...form, minStockLevel: Number(e.target.value) })}
              />
            </Field>
            <Field label="Maximum Stock Level" hint="Optional">
              <Input
                type="number"
                min={0}
                value={form.maxStockLevel}
                onChange={(e) => setForm({ ...form, maxStockLevel: e.target.value })}
              />
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as "ACTIVE" | "DISCONTINUED" })}
              >
                <option value="ACTIVE">Active</option>
                <option value="DISCONTINUED">Discontinued</option>
              </Select>
            </Field>
          </div>

          {formError ? <p className="text-sm text-rose-600">{formError}</p> : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : editing ? "Save Changes" : "Create Product"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!lotsProduct} onClose={() => setLotsProduct(null)} title={`Cartons — ${lotsProduct?.name || ""}`} wide>
        {lotsLoading ? (
          <div className="flex items-center justify-center py-10 text-slate-400">
            <Spinner className="mr-2" /> Loading...
          </div>
        ) : !lots || lots.length === 0 ? (
          <EmptyState title="No cartons recorded yet" description="Cartons appear here once stock is received for this product." />
        ) : (
          <div className="flex items-center gap-2 mb-4">
            <Package2 className="h-4 w-4 text-indigo-500" />
            <p className="text-sm text-slate-500">
              {lots.filter((l) => l.status === "FULL").length} full ·{" "}
              {lots.filter((l) => l.status === "PARTIALLY_USED").length} partial ·{" "}
              {lots.filter((l) => l.status === "EMPTY").length} empty
            </p>
          </div>
        )}
        {lots && lots.length > 0 ? (
          <div className="overflow-y-auto max-h-96">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500 uppercase tracking-wide">
                  <th className="py-2 pr-4">Carton</th>
                  <th className="py-2 pr-4 text-right">Original</th>
                  <th className="py-2 pr-4 text-right">Remaining</th>
                  <th className="py-2 pr-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lots.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 font-medium text-slate-900">{l.lotNumber}</td>
                    <td className="py-2 pr-4 text-right text-slate-500">
                      {formatCartonAmount(l.originalQuantity, true, lotsProduct?.unit || "pcs")}
                    </td>
                    <td className="py-2 pr-4 text-right font-medium">
                      {formatCartonAmount(l.remainingQuantity, l.status === "FULL", lotsProduct?.unit || "pcs")}
                    </td>
                    <td className="py-2 pr-4">
                      <Badge tone={l.status === "FULL" ? "green" : l.status === "PARTIALLY_USED" ? "yellow" : "gray"}>
                        {l.status === "PARTIALLY_USED" ? "Partial" : l.status === "FULL" ? "Full" : "Empty"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense>
      <ProductsPageInner />
    </Suspense>
  );
}
