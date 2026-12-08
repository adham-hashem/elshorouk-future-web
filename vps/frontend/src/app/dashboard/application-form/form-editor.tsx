"use client";
import { useRef, useState } from "react";
import { FileText, FileType2, Loader2, Trash2, Type } from "lucide-react";
import { ActionForm, Field, SubmitButton } from "@/components/ui";
import { FileInput } from "@/components/file-input";
import { useI18n, useToast } from "@/components/providers";
import { saveApplicationForm } from "@/app/actions/form";
import { cn, fontCqw } from "@/lib/utils";

type Page = { url: string; w: number; h: number };
type Placed = { key: string; page: number; x: number; y: number; size: number; align: "l" | "r" };
type Form = { mode: string; text_ar: string; pages: Page[]; fields: Placed[]; docx_path: string | null };
type KeyDef = { key: string; ar: string };

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";

function loadPdfJs(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = PDFJS + "pdf.min.js";
    s.onload = () => {
      w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js";
      res(w.pdfjsLib);
    };
    s.onerror = () => rej(new Error("pdf.js"));
    document.head.appendChild(s);
  });
}

async function uploadBlob(blob: Blob, name: string): Promise<string> {
  const fd = new FormData();
  fd.set("bucket", "public");
  fd.set("file", new File([blob], name, { type: blob.type }));
  const r = await (await fetch("/api/files/upload", { method: "POST", body: fd })).json();
  if (!r.ok) throw new Error(r.error || "upload");
  return r.publicUrl as string;
}

export function FormEditor({ form, keys, extra }: { form: Form; keys: KeyDef[]; extra: KeyDef[] }) {
  const { t } = useI18n();
  const toast = useToast();
  const [mode, setMode] = useState(form.mode || "text");
  const [text, setText] = useState(form.text_ar ?? "");
  const [pages, setPages] = useState<Page[]>(form.pages ?? []);
  const [fields, setFields] = useState<Placed[]>(form.fields ?? []);
  const [docx, setDocx] = useState(form.docx_path ?? "");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState("");
  const [sel, setSel] = useState<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const all = [...keys, ...extra];
  const label = (k: string) => all.find((x) => x.key === k)?.ar.replace(/_/g, " ") ?? k;

  function insert(k: string) {
    const el = area.current;
    const tag = `{{${all.find((x) => x.key === k)?.ar ?? k}}}`;
    if (!el) return setText(text + tag);
    const s = el.selectionStart, e = el.selectionEnd;
    setText(text.slice(0, s) + tag + text.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + tag.length, s + tag.length); });
  }

  async function onPdf(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const out: Page[] = [];
      if (file.type === "application/pdf") {
        const lib = await loadPdfJs();
        const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
        for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) {
          const pg = await pdf.getPage(i);
          const vp = pg.getViewport({ scale: 1.6 });
          const c = document.createElement("canvas");
          c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          await pg.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise;
          const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.88));
          out.push({ url: await uploadBlob(blob, `form-page-${i}.jpg`), w: c.width, h: c.height });
        }
      } else if (file.type.startsWith("image/")) {
        const bmp = await createImageBitmap(file);
        out.push({ url: await uploadBlob(file, file.name), w: bmp.width, h: bmp.height });
      } else throw new Error("type");
      setPages(out);
      setFields([]);
    } catch (e) {
      toast(String((e as Error).message || e), "err");
    } finally {
      setBusy(false);
    }
  }

  function place(pageIdx: number, ev: React.MouseEvent<HTMLDivElement>) {
    if (!pick) return toast(t("af.pick_field"), "err");
    const r = ev.currentTarget.getBoundingClientRect();
    const x = ((ev.clientX - r.left) / r.width) * 100;
    const y = ((ev.clientY - r.top) / r.height) * 100;
    setFields([...fields, { key: pick, page: pageIdx, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, size: 12, align: "r" }]);
    setSel(fields.length);
  }
  const upd = (i: number, patch: Partial<Placed>) => setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const modes: [string, string, string, React.ReactNode][] = [
    ["text", t("af.mode_text"), t("af.mode_text_d"), <Type key="a" className="size-5" />],
    ["pdf", t("af.mode_pdf"), t("af.mode_pdf_d"), <FileText key="b" className="size-5" />],
    ["docx", t("af.mode_docx"), t("af.mode_docx_d"), <FileType2 key="c" className="size-5" />],
  ];

  return (
    <ActionForm action={saveApplicationForm} className="space-y-5">
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="text_ar" value={text} />
      <input type="hidden" name="pages" value={JSON.stringify(pages)} />
      <input type="hidden" name="fields" value={JSON.stringify(fields)} />

      <div className="grid md:grid-cols-3 gap-3">
        {modes.map(([k, title, desc, icon]) => (
          <button key={k} type="button" onClick={() => setMode(k)}
            className={cn("card p-4 text-start transition border-2", mode === k ? "border-primary bg-primary/5" : "border-transparent hover:border-primary/30")}>
            <span className="flex items-center gap-2 font-black">{icon}{title}</span>
            <span className="block text-xs text-muted mt-1">{desc}</span>
          </button>
        ))}
      </div>

      <div className="card p-4 space-y-3">
        <p className="text-sm font-bold">{t("af.insert")}</p>
        <div className="flex flex-wrap gap-1.5">
          {all.map((k) => (
            <button key={k.key} type="button" onClick={() => mode === "text" ? insert(k.key) : setPick(k.key)}
              className={cn("badge cursor-pointer", pick === k.key && mode === "pdf" ? "bg-primary text-white" : "bg-primary/10 text-primary hover:bg-primary/20")}>
              {k.ar.replace(/_/g, " ")}
            </button>
          ))}
        </div>
      </div>

      {mode === "text" && (
        <Field label={t("af.text_label")}>
          <textarea ref={area} value={text} onChange={(e) => setText(e.target.value)} rows={18} className="input leading-8" />
        </Field>
      )}

      {mode === "docx" && (
        <div className="card p-4 space-y-3">
          <FileInput name="docx_path" bucket="public" kind="file" defaultValue={docx} onChange={setDocx} label={t("af.docx_upload")} />
          <p className="text-xs text-muted">{t("af.docx_hint")}</p>
          <p className="text-xs text-muted" dir="ltr">e.g. {"{{الاسم}} · {{الرقم_القومي}} · {{full_name_ar}} · {{program}}"}</p>
        </div>
      )}

      {mode === "pdf" && (
        <div className="space-y-4">
          <div className="card p-4 flex flex-wrap items-center gap-3">
            <label className="btn-outline cursor-pointer">
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              {busy ? t("af.uploading") : t("af.upload_pdf")}
              <input type="file" accept="application/pdf,image/png,image/jpeg" className="hidden" disabled={busy} onChange={(e) => onPdf(e.target.files?.[0])} />
            </label>
            <span className="text-sm text-muted">{t("af.place_hint")}</span>
            {pick && <span className="badge bg-primary text-white">{label(pick)}</span>}
          </div>
          <div className="grid xl:grid-cols-[1fr_320px] gap-4 items-start">
            <div className="space-y-4">
              {pages.map((pg, idx) => (
                <div key={pg.url} className="relative mx-auto max-w-[794px] shadow border border-border bg-white cursor-crosshair select-none"
                  style={{ containerType: "inline-size" }} onClick={(e) => place(idx, e)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pg.url} alt="" className="w-full block pointer-events-none" draggable={false} />
                  {fields.map((f, i) => f.page === idx && (
                    <span key={i}
                      onClick={(e) => { e.stopPropagation(); setSel(i); }}
                      className={cn("absolute whitespace-nowrap font-bold leading-none px-0.5 rounded", sel === i ? "bg-primary/30 ring-1 ring-primary" : "bg-amber-300/50")}
                      style={{ top: `${f.y}%`, [f.align === "r" ? "right" : "left"]: `${f.align === "r" ? 100 - f.x : f.x}%`, fontSize: fontCqw(f.size), transform: "translateY(-50%)", color: "#111" }}>
                      {label(f.key)}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <div className="card p-4 space-y-2 xl:sticky xl:top-20">
              <p className="font-black text-sm">{t("af.placed")} ({fields.length})</p>
              {fields.map((f, i) => (
                <div key={i} className={cn("flex items-center gap-2 rounded-lg p-1.5", sel === i && "bg-primary/10")} onClick={() => setSel(i)}>
                  <span className="text-xs font-bold flex-1 truncate">{label(f.key)} <span className="text-muted">· {f.page + 1}</span></span>
                  <input type="number" min={6} max={40} value={f.size} onChange={(e) => upd(i, { size: Number(e.target.value) || 12 })} className="input w-16 py-1 text-xs" title={t("af.size")} />
                  <button type="button" className="btn-ghost btn-sm" onClick={() => upd(i, { align: f.align === "r" ? "l" : "r" })} title="↔">{f.align === "r" ? "→|" : "|←"}</button>
                  <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => { setFields(fields.filter((_, j) => j !== i)); setSel(null); }}><Trash2 className="size-4" /></button>
                </div>
              ))}
              {!fields.length && <p className="text-xs text-muted">{t("af.place_hint")}</p>}
            </div>
          </div>
        </div>
      )}

      <SubmitButton>{t("c.save")}</SubmitButton>
    </ActionForm>
  );
}
