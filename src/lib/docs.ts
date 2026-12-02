import "server-only";
import { admin } from "./supabase/server";

export const DOC_KEYS = ["photo_path", "id_card_path", "birth_cert_path", "qualification_path"] as const;

/** Returns signed (temporary) URLs for the student's private documents keyed by field. */
export async function studentDocUrls(student: any, fields: { key: string; type: string }[]) {
  const entries: [string, string][] = [];
  for (const k of DOC_KEYS) if (student?.[k]) entries.push([k, student[k]]);
  for (const f of fields)
    if ((f.type === "image" || f.type === "file") && student?.custom_data?.[f.key]) entries.push([`cf_${f.key}`, String(student.custom_data[f.key])]);
  const out: Record<string, string | null> = {};
  if (!entries.length) return out;
  const { data } = await admin().storage.from("documents").createSignedUrls(entries.map((e) => e[1]), 3600);
  entries.forEach(([k], i) => (out[k] = data?.[i]?.signedUrl ?? null));
  return out;
}
