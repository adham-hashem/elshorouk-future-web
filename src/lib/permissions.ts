export type Role = "admin" | "student_affairs" | "accountant" | "student";
export const STAFF_ROLES: Role[] = ["admin", "student_affairs", "accountant"];
export const ALL_ROLES: Role[] = ["admin", "student_affairs", "accountant", "student"];

/** Every permission in the system. Admin always has all of them. */
export const PERMISSIONS = [
  "students.view",
  "students.create",
  "students.edit",
  "students.delete",
  "students.documents",
  "students.account",
  "enrollments.manage",
  "applications.manage",
  "finance.view",
  "orders.create",
  "orders.cancel",
  "payments.confirm",
  "payments.void",
  "installments.manage",
  "programs.manage",
  "years.manage",
  "fields.manage",
  "users.manage",
  "settings.manage",
  "activity.view",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export type PermissionMatrix = Record<"student_affairs" | "accountant", Permission[]>;

export const DEFAULT_PERMISSIONS: PermissionMatrix = {
  student_affairs: [
    "students.view",
    "students.create",
    "students.edit",
    "students.documents",
    "students.account",
    "enrollments.manage",
    "applications.manage",
    "finance.view",
  ],
  accountant: ["students.view", "finance.view", "payments.confirm", "activity.view"],
};

export function permissionsFor(role: Role, matrix: PermissionMatrix | undefined): Set<Permission> {
  if (role === "admin") return new Set(PERMISSIONS);
  if (role === "student") return new Set();
  const m = { ...DEFAULT_PERMISSIONS, ...(matrix ?? {}) };
  return new Set((m[role] ?? []).filter((p) => (PERMISSIONS as readonly string[]).includes(p)));
}
