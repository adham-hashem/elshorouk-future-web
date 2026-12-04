import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError, SESSION_COOKIE } from "./api";
import type { Permission, Role } from "./permissions";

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

/** The signed-in user (validated by the API on every request, once per render). */
export const getSession = cache(async (): Promise<Session | null> => {
  if (!(await cookies()).get(SESSION_COOKIE)?.value) return null;
  try {
    const r = await api<{ user: Session["user"]; profile: Profile; perms: Permission[]; roleName: Session["roleName"] }>("/auth/me");
    return { user: { id: r.user.id, email: r.user.email ?? undefined }, profile: r.profile, perms: new Set(r.perms), roleName: r.roleName };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

/** For pages: redirect away when not allowed. */
export async function requireStaff(perm?: Permission) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.profile.role === "student") redirect("/portal");
  if (perm && !s.perms.has(perm)) redirect("/dashboard?denied=1");
  return s;
}

export function can(s: Session | null, p: Permission) {
  return !!s && s.perms.has(p);
}
