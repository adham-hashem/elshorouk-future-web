"use server";
import { revalidatePath } from "next/cache";
import { act } from "@/lib/action";

export async function saveStudent(fd: FormData) {
  const r = await act<string>("student-save", fd);
  if (r.ok) revalidatePath("/dashboard/students");
  return r;
}

export async function deleteStudent(id: string) {
  return act("student-delete", { id });
}

export async function createStudentAccount(id: string, password?: string) {
  return act("student-account", { id, password })
}

export async function setStudentPassword(studentId: string, password?: string) {
  return act("user-set-password", { student_id: studentId, password: password ?? "" });
}
