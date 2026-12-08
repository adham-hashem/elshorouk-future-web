import { notFound } from "next/navigation";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { api, apiOrNull } from "@/lib/api";
import { PrintBar } from "@/components/print-bar";
import { fontCqw } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Form = { mode: string; text_ar: string; pages: { url: string; w: number; h: number }[]; fields: { key: string; page: number; x: number; y: number; size: number; align?: string }[]; docx_path: string | null };

export default async function ApplicationFormPrint({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("students.view");
  const { t, settings } = await getI18n();
  const { id } = await params;
  const [r, vals] = await Promise.all([
    api<{ form: Form; keys: { key: string; ar: string }[] }>("/data/application-form"),
    apiOrNull<Record<string, string>>(`/data/students/${encodeURIComponent(id)}/form-values`),
  ]);
  if (!vals) notFound();
  const form = r.form;
  const val = (k: string) => vals[k] ?? "";
  const byAr = new Map(r.keys.map((k) => [k.ar, k.key]));
  const fill = (txt: string) => txt.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, raw: string) => {
    const k = raw.trim().replace(/ /g, "_");
    return val(byAr.get(k) ?? k);
  });

  const ready = form.mode === "docx" ? !!form.docx_path : form.mode === "pdf" ? form.pages.length > 0 : form.text_ar.trim() !== "";
  if (!ready) {
    return (
      <div className="p-10 text-center space-y-3">
        <p className="font-bold">{t("af.not_ready")}</p>
        <Link href="/dashboard/application-form" className="btn-primary">{t("d.application_form")}</Link>
      </div>
    );
  }

  if (form.mode === "docx") {
    return (
      <div className="p-10 text-center space-y-4">
        <p className="font-black text-lg">{val("full_name_ar")} — {val("code")}</p>
        <a href={`/dashboard/students/${id}/application-form/docx`} className="btn-primary"><Download className="size-4" />{t("af.download_docx")}</a>
      </div>
    );
  }

  return (
    <div className="bg-white text-black min-h-screen">
      <style>{`@page{size:A4;margin:0}@media print{body{background:#fff}}`}</style>
      <PrintBar />
      {form.mode === "pdf" ? (
        <div>
          {form.pages.map((pg, idx) => (
            <div key={pg.url} className="relative mx-auto bg-white" style={{ width: "210mm", containerType: "inline-size", breakAfter: "page" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pg.url} alt="" className="block w-full" />
              {form.fields.filter((f) => f.page === idx).map((f, i) => (
                <span key={i} className="absolute whitespace-nowrap font-bold leading-none"
                  style={{ top: `${f.y}%`, [f.align === "l" ? "left" : "right"]: `${f.align === "l" ? f.x : 100 - f.x}%`, fontSize: fontCqw(f.size), transform: "translateY(-50%)" }}>
                  {val(f.key)}
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="mx-auto bg-white p-[16mm]" style={{ width: "210mm", minHeight: "297mm" }} dir="rtl">
          <div className="flex items-center gap-4 border-b-2 border-black pb-3 mb-6">
            {settings.site.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.site.logo_url} alt="" className="size-14 object-contain" />
            )}
            <div>
              <p className="text-xl font-black">{settings.site.name_ar}</p>
              <p className="text-gray-600 text-sm">{settings.site.name_en}</p>
            </div>
          </div>
          <div className="whitespace-pre-wrap leading-9 text-[15px]">{fill(form.text_ar)}</div>
        </div>
      )}
    </div>
  );
}
