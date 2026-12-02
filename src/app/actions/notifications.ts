"use server";
import { admin } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";

export async function fetchNotifications() {
  const s = await getSession();
  if (!s) return { unread: 0, items: [] as any[] };
  const db = admin();
  const [{ count }, { data }] = await Promise.all([
    db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", s.user.id).is("read_at", null),
    db.from("notifications").select("*").eq("user_id", s.user.id).order("created_at", { ascending: false }).limit(12),
  ]);
  return { unread: count ?? 0, items: data ?? [] };
}

export async function markRead(id: string | "all", unread = false) {
  const s = await getSession();
  if (!s) return { ok: false as const, error: "UNAUTHORIZED" };
  let q = admin()
    .from("notifications")
    .update({ read_at: unread ? null : new Date().toISOString() } as never)
    .eq("user_id", s.user.id);
  if (id !== "all") q = q.eq("id", id);
  else q = q.is("read_at", null);
  await q;
  return { ok: true as const };
}
