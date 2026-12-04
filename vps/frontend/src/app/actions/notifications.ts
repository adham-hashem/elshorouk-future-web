"use server";
import { api, apiPost } from "@/lib/api";

export async function fetchNotifications() {
  try {
    return await api<{ unread: number; items: any[] }>("/notifications/bell");
  } catch {
    return { unread: 0, items: [] as any[] };
  }
}

export async function markRead(id: string | "all", unread = false) {
  const r = await apiPost("/notifications/read", { id, unread: unread ? "1" : "0" });
  return r.ok ? ({ ok: true as const }) : ({ ok: false as const, error: r.error });
}
