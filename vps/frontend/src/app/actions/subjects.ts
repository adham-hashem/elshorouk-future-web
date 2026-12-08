"use server";
import { act } from "@/lib/action";

export async function saveSubject(fd: FormData) { return act("subject-save", fd); }
export async function deleteSubject(id: string) { return act("subject-delete", { id }); }
export async function saveLecture(fd: FormData) { return act("lecture-save", fd); }
export async function deleteLecture(id: string) { return act("lecture-delete", { id }); }
