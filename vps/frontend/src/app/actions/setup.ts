"use server";
import { revalidateTag } from "next/cache";
import { act } from "@/lib/action";

// ------------------------------------------------------------------ programs
export async function saveProgram(fd: FormData) {
  const r = await act("program-save", fd);
  if (r.ok) revalidateTag("programs");
  return r;
}

export async function deleteProgram(id: string) {
  const r = await act("program-delete", { id });
  if (r.ok) revalidateTag("programs");
  return r;
}

export async function savePrice(fd: FormData) {
  return act("price-save", fd);
}

export async function deletePrice(program_id: string, intake_id: string) {
  return act("price-delete", { program_id, intake_id });
}

// ------------------------------------------------------------------ academic years & intakes
export async function saveYear(fd: FormData) {
  return act("year-save", fd);
}

export async function deleteYear(id: string) {
  return act("year-delete", { id });
}

export async function saveIntake(fd: FormData) {
  return act("intake-save", fd);
}

export async function deleteIntake(id: string) {
  return act("intake-delete", { id });
}

// ------------------------------------------------------------------ custom student fields
export async function saveField(fd: FormData) {
  return act("field-save", fd);
}

export async function deleteField(id: string) {
  return act("field-delete", { id });
}

// ------------------------------------------------------------------ custom roles (admin only)
export async function saveRole(fd: FormData) {
  return act("role-save", fd);
}

export async function deleteRole(id: string) {
  return act("role-delete", { id });
}

// ------------------------------------------------------------------ users
export async function createUser(fd: FormData) {
  return act("user-create", fd);
}

export async function updateUser(fd: FormData) {
  return act("user-update", fd);
}

export async function deleteUser(id: string) {
  return act("user-delete", { id });
}

export async function sendUserReset(email: string) {
  return act("user-reset", { email });
}

export async function setUserPassword(userId: string, password?: string) {
  return act("user-set-password", { user_id: userId, password: password ?? "" });
}

// ------------------------------------------------------------------ applications
export async function setApplicationStatus(id: string, status: string) {
  return act("application-status", { id, status });
}

export async function deleteApplication(id: string) {
  return act("application-delete", { id });
}
