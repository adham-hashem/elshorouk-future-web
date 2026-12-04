export type Role = "admin" | "student_affairs" | "accountant" | "student" | "custom";
export const STAFF_ROLES: Role[] = ["admin", "student_affairs", "accountant", "custom"];
export const ALL_ROLES: Role[] = ["admin", "student_affairs", "accountant", "student", "custom"];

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

const valid = (list: string[] | null | undefined) => (list ?? []).filter((p) => (PERMISSIONS as readonly string[]).includes(p)) as Permission[];

/** `customPerms` = permissions of the user's custom role (only used when role === "custom"). */
export function permissionsFor(role: Role, matrix: PermissionMatrix | undefined, customPerms?: string[] | null): Set<Permission> {
  if (role === "admin") return new Set(PERMISSIONS);
  if (role === "student") return new Set();
  if (role === "custom") return new Set(valid(customPerms));
  const m = { ...DEFAULT_PERMISSIONS, ...(matrix ?? {}) };
  return new Set(valid(m[role]));
}
