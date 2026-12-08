import "server-only";
import { cookies, headers as reqHeaders } from "next/headers";

/** Base URL of the ASP.NET Core API as seen from the web server (e.g. http://elshorouk-api:8080 inside Docker). */
export const API_URL = (process.env.API_URL || "http://localhost:5080").replace(/\/$/, "");
export const SESSION_COOKIE = "sf_session";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function headers(extra?: Record<string, string>) {
  const h: Record<string, string> = { ...extra };
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) h.Authorization = `Bearer ${token}`;
  // pass the real visitor IP (set by Caddy) so the API can rate-limit per visitor
  const xff = (await reqHeaders()).get("x-forwarded-for");
  if (xff) h["X-Forwarded-For"] = xff;
  if (process.env.INTERNAL_API_KEY) h["X-Internal-Key"] = process.env.INTERNAL_API_KEY;
  return h;
}

/** GET any endpoint (files, downloads) with the current user's session and return the raw Response. */
export async function apiRaw(path: string): Promise<Response> {
  return fetch(`${API_URL}/api${path}`, { headers: await headers(), cache: "no-store" });
}

/** GET a JSON endpoint of the API with the current user's session. */
export async function api<T = any>(path: string, params?: Record<string, string | number | undefined | null>): Promise<T> {
  let url = `${API_URL}/api${path}`;
  if (params) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
    const s = q.toString();
    if (s) url += (url.includes("?") ? "&" : "?") + s;
  }
  const r = await fetch(url, { headers: await headers(), cache: "no-store" });
  if (!r.ok) throw new ApiError(r.status, `${r.status} ${path}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** GET that returns null on 404 (for pages that call notFound()). */
export async function apiOrNull<T = any>(path: string): Promise<T | null> {
  try {
    return await api<T>(path);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export type ApiResult<T = unknown> = { ok: true; message?: string; data?: T } | { ok: false; error: string; detail?: string };

/** POST a form to the API (server actions use this). */
export async function apiPost<T = unknown>(path: string, body: FormData | Record<string, unknown>): Promise<ApiResult<T>> {
  let fd: FormData;
  if (body instanceof FormData) fd = body;
  else {
    fd = new FormData();
    for (const [k, v] of Object.entries(body)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) v.forEach((x) => fd.append(k, String(x)));
      else fd.set(k, String(v));
    }
  }
  const r = await fetch(`${API_URL}/api${path}`, { method: "POST", body: fd, headers: await headers(), cache: "no-store" });
  if (!r.ok) return { ok: false, error: r.status === 401 || r.status === 403 ? "c.not_allowed" : "c.error", detail: `HTTP ${r.status}` };
  return (await r.json()) as ApiResult<T>;
}
