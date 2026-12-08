"use server";
import { act } from "@/lib/action";

export async function saveApplicationForm(fd: FormData) {
  return act("application-form-save", fd);
}
