"use server";
import { act } from "@/lib/action";

export async function submitApplication(fd: FormData) {
  return act("/public/apply", fd);
}
