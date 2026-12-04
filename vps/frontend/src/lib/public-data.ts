import "server-only";
import { unstable_cache } from "next/cache";
import { API_URL } from "./api";

async function get<T>(path: string, fallback: T): Promise<T> {
  try {
    const r = await fetch(`${API_URL}/api/public${path}`, { cache: "no-store" });
    if (!r.ok) return fallback;
    return (await r.json()) as T;
  } catch (e) {
    console.error("public data load failed:", path, e);
    return fallback;
  }
}

export const getPublicPrograms = unstable_cache(() => get<any[]>("/programs", []), ["public-programs"], { tags: ["programs"], revalidate: 600 });

export const getNavPages = unstable_cache(() => get<any[]>("/nav-pages", []), ["nav-pages"], { tags: ["pages"], revalidate: 600 });

export async function getPage(slug: string) {
  return get<any | null>(`/pages/${encodeURIComponent(slug)}`, null);
}
