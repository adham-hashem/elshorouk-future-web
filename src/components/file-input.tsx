"use client";
import { useRef, useState } from "react";
import { FileText, ImagePlus, Loader2, Trash2, Upload } from "lucide-react";
import { createUpload } from "@/app/actions/upload";
import { browserClient } from "@/lib/supabase/client";
import { useI18n, useToast } from "./providers";

/** Downscale big photos in the browser before upload (keeps storage small & uploads fast). */
async function compress(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 1800;
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } catch {
    return file;
  }
}

export function FileInput({
  name,
  bucket,
  defaultValue,
  previewUrl,
  kind = "image",
  label,
  required,
  onChange,
}: {
  onChange?: (v: string) => void;
  name: string;
  bucket: "documents" | "public";
  defaultValue?: string | null;
  previewUrl?: string | null;
  kind?: "image" | "file";
  label?: string;
  required?: boolean;
}) {
  const { t } = useI18n();
  const toast = useToast();
  const [value, setValueRaw] = useState(defaultValue ?? "");
  const setValue = (v: string) => {
    setValueRaw(v);
    onChange?.(v);
  };
  const [preview, setPreview] = useState<string | null>(previewUrl ?? (bucket === "public" ? defaultValue ?? null : null));
  const [isPdf, setIsPdf] = useState(/\.pdf($|\?)/i.test(defaultValue ?? ""));
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setBusy(true);
    try {
      const file = await compress(f);
      const ext = file.name.split(".").pop() || "bin";
      const r = await createUpload(bucket, ext);
      if (!r.ok) throw new Error(r.error);
      const { error } = await browserClient().storage.from(bucket).uploadToSignedUrl(r.path, r.token, file, {
        contentType: file.type || undefined,
      });
      if (error) throw error;
      setValue(bucket === "public" ? r.publicUrl! : r.path);
      setIsPdf(file.type === "application/pdf");
      setPreview(file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
    } catch (e) {
      toast(`${t("c.error")}: ${e instanceof Error ? e.message : e}`, "err");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div>
      {label && (
        <label className="label">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      <input type="hidden" name={name} value={value} />
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-border p-2.5 bg-bg/40">
        <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-surface border border-border grid place-items-center">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" className="size-full object-cover" />
          ) : value ? (
            <FileText className="size-7 text-primary" />
          ) : kind === "image" ? (
            <ImagePlus className="size-7 text-muted" />
          ) : (
            <FileText className="size-7 text-muted" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-outline btn-sm" disabled={busy} onClick={() => ref.current?.click()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            {busy ? t("c.uploading") : t("c.upload")}
          </button>
          {value && !busy && (
            <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => { setValue(""); setPreview(null); }}>
              <Trash2 className="size-4" /> {t("c.remove")}
            </button>
          )}
          {value && isPdf && <span className="badge bg-primary/10 text-primary">PDF</span>}
        </div>
        <input
          ref={ref}
          type="file"
          hidden
          accept={kind === "image" ? "image/*,application/pdf" : "image/*,application/pdf,.doc,.docx"}
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
    </div>
  );
}
