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

type CR = { name_ar: string; name_en: string | null; permissions: string[] };

export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  // getClaims() verifies the JWT locally (asymmetric signing keys, JWKS cached) — no Auth
  // server round trip per request. Disabled accounts are still caught by `profile.active`.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  // One query for profile + custom role, in parallel with the (cached) settings.
  const [{ data: profile }, settings] = await Promise.all([
    admin().from("profiles").select("*, custom_roles(name_ar,name_en,permissions)").eq("id", claims.sub).maybeSingle(),
    getSettings(),
  ]);
  if (!profile || !(profile as Profile).active) return null;
  const { custom_roles, ...p } = profile as Profile & { custom_roles: CR | null };
  const cr = p.role === "custom" ? custom_roles : null;
  return {
    user: { id: claims.sub, email: (claims.email as string | undefined) ?? undefined },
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
