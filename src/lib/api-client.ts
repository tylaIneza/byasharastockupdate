export class ApiClientError extends Error {
  status: number;
  issues?: unknown;
  constructor(message: string, status: number, issues?: unknown) {
    super(message);
    this.status = status;
    this.issues = issues;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message = (body && (body.error as string)) || res.statusText || "Request failed";
    throw new ApiClientError(message, res.status, body?.issues);
  }

  return body as T;
}

export const apiGet = <T,>(url: string) => apiFetch<T>(url);
export const apiPost = <T,>(url: string, data?: unknown) =>
  apiFetch<T>(url, { method: "POST", body: data ? JSON.stringify(data) : undefined });
export const apiPatch = <T,>(url: string, data?: unknown) =>
  apiFetch<T>(url, { method: "PATCH", body: data ? JSON.stringify(data) : undefined });
export const apiDelete = <T,>(url: string) => apiFetch<T>(url, { method: "DELETE" });
