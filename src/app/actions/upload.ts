"use server";
import { randomUUID } from "crypto";
import { admin } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";

const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp", "gif", "pdf", "svg", "ico", "doc", "docx"];

export async function createUpload(bucket: "documents" | "public", ext: string) {
  const s = await getSession();
  if (!s || s.profile.role === "student") return { ok: false as const, error: "UNAUTHORIZED" };
  const okPerm =
    bucket === "documents"
      ? ["students.create", "students.edit", "students.documents"].some((p) => s.perms.has(p as never))
      : ["settings.manage", "programs.manage"].some((p) => s.perms.has(p as never));
  if (!okPerm) return { ok: false as const, error: "FORBIDDEN" };
  const e = ext.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!ALLOWED_EXT.includes(e)) return { ok: false as const, error: "BAD_TYPE" };
  const d = new Date();
  const path = `${bucket === "documents" ? "students" : "site"}/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${e}`;
  const { data, error } = await admin().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) return { ok: false as const, error: error?.message ?? "UPLOAD_FAILED" };
  const publicUrl = bucket === "public" ? admin().storage.from("public").getPublicUrl(path).data.publicUrl : null;
  return { ok: true as const, path, token: data.token, publicUrl };
}
