import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { admin, createClient } from "./supabase/server";
import { getSettings } from "./settings";
import { permissionsFor, type Permission, type Role } from "./permissions";

export type Profile = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  role_id: string | null;
  active: boolean;
  student_id: string | null;
};

export type Session = {
  user: { id: string; email?: string };
  profile: Profile;
  perms: Set<Permission>;
  /** Name of the custom role (null for built-in roles). */
  roleName: { name_ar: string; name_en: string | null } | null;
};

export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await admin().from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !(profile as Profile).active) return null;
  const settings = await getSettings();
  const p = profile as Profile;
  type CR = { name_ar: string; name_en: string | null; permissions: string[] };
  let cr = null as CR | null;
  if (p.role === "custom" && p.role_id) {
    const { data: row } = await admin().from("custom_roles").select("name_ar,name_en,permissions").eq("id", p.role_id).maybeSingle();
    cr = (row as CR | null) ?? null;
  }
  return {
    user: { id: data.user.id, email: data.user.email },
    profile: p,
    perms: permissionsFor(p.role, settings.permissions, cr?.permissions),
    roleName: cr ? { name_ar: cr.name_ar, name_en: cr.name_en } : null,
  };
});

/** For pages: redirect away when not allowed. */
export async function requireStaff(perm?: Permission) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.profile.role === "student") redirect("/portal");
  if (perm && !s.perms.has(perm)) redirect("/dashboard?denied=1");
  return s;
}

export class ActionError extends Error {}

/** For server actions: throw when not allowed. */
export async function assertPerm(...perms: Permission[]) {
  const s = await getSession();
  if (!s || s.profile.role === "student") throw new ActionError("UNAUTHORIZED");
  for (const p of perms) if (!s.perms.has(p)) throw new ActionError("FORBIDDEN");
  return s;
}

export function can(s: Session | null, p: Permission) {
  return !!s && s.perms.has(p);
}
