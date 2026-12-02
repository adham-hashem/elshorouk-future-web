import "server-only";
import { admin } from "./supabase/server";
import { getSettings } from "./settings";
import { permissionsFor, type Permission, type Role } from "./permissions";
import { sendMail, siteUrl, escapeHtml } from "./mail";
import type { Session } from "./auth";

import { DICT, type DictKey } from "./dict";

export const titles = (key: DictKey) => ({ title_ar: DICT[key][0] as string, title_en: DICT[key][1] as string });

type Payload ={ title_ar: string; title_en: string; body_ar?: string; body_en?: string; link?: string };

/** Notify every active staff member that has the given permission (admins always included). */
export async function notifyPerm(perm: Permission | null, p: Payload, exceptUserId?: string) {
  const db = admin();
  const settings = await getSettings();
  const [{ data }, { data: crs }] = await Promise.all([
    db.from("profiles").select("id,email,role,role_id").eq("active", true).neq("role", "student"),
    db.from("custom_roles").select("id,permissions"),
  ]);
  const customPerms = new Map(((crs ?? []) as { id: string; permissions: string[] }[]).map((r) => [r.id, r.permissions]));
  const targets = ((data ?? []) as { id: string; email: string | null; role: Role; role_id: string | null }[]).filter(
    (u) =>
      u.id !== exceptUserId &&
      (perm === null ? u.role === "admin" : permissionsFor(u.role, settings.permissions, u.role_id ? customPerms.get(u.role_id) : null).has(perm)),
  );
  if (!targets.length) return;
  await db.from("notifications").insert(targets.map((u) => ({ user_id: u.id, ...p })) as never);
  if (settings.finance.staff_email_notifications) {
    await Promise.all(
      targets
        .filter((u) => u.email)
        .map((u) =>
          sendMail({
            to: u.email!,
            subject: p.title_ar,
            heading: p.title_ar,
            bodyHtml: `<p>${escapeHtml(p.body_ar ?? "")}</p>`,
            button: p.link ? { label: "فتح", url: siteUrl() + p.link } : undefined,
          }),
        ),
    );
  }
}

export async function notifyUser(userId: string | null | undefined, p: Payload) {
  if (!userId) return;
  await admin().from("notifications").insert({ user_id: userId, ...p } as never);
}

/** Write to the activity log and bump the student to the top of the list. */
export async function logActivity(
  s: Session | null,
  action: string,
  opts: { entity?: string; entityId?: string; studentId?: string | null; details?: Record<string, unknown>; summary?: string } = {},
) {
  const db = admin();
  await db.from("activity_log").insert({
    actor_id: s?.user.id ?? null,
    actor_name: s?.profile.full_name ?? null,
    action,
    entity: opts.entity ?? null,
    entity_id: opts.entityId ?? null,
    student_id: opts.studentId ?? null,
    details: { ...(opts.details ?? {}), ...(opts.summary ? { summary: opts.summary } : {}) },
  } as never);
  if (opts.studentId) {
    await db
      .from("students")
      .update({ last_activity_at: new Date().toISOString(), last_activity: opts.summary ?? action } as never)
      .eq("id", opts.studentId);
  }
}
