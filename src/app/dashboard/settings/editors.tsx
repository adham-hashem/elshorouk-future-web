"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, ChevronDown, Eye, EyeOff, Loader2, Plus, Save, Trash2, Send } from "lucide-react";
import { useI18n, useToast } from "@/components/providers";
import { FileInput } from "@/components/file-input";
import { IconPicker } from "../programs/program-form";
import { saveSettings, sendTestEmail } from "@/app/actions/settings";
import type { AllSettings, HomeSection, SectionType } from "@/lib/defaults";
import { DICT } from "@/lib/dict";
import { hexToRgb, uid } from "@/lib/utils";

// ------------------------------------------------------------ shared save hook
function useSave(key: keyof AllSettings) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const save = async (value: unknown) => {
    setBusy(true);
    const r = await saveSettings(key, JSON.stringify(value));
    setBusy(false);
    if (r.ok) {
      toast(r.message ?? "✓");
      router.refresh();
    } else toast(r.error, "err");
  };
  return { busy, save };
}

function SaveBar({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <div className="sticky bottom-3 z-10 mt-6">
      <button type="button" className="btn-primary px-10 py-3 shadow-xl" disabled={busy} onClick={onClick}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
        {t("c.save")}
      </button>
    </div>
  );
}

function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <FileInput name="_img" bucket="public" defaultValue={value} label={label} onChange={onChange} />;
}

// ------------------------------------------------------------ General
type FieldDef = { k: string; label: string; type?: "text" | "textarea" | "bool" | "image" | "ltr" };

export function GeneralEditor({ initial }: { initial: AllSettings["site"] }) {
  const { t } = useI18n();
  const [v, setV] = useState<any>(initial);
  const { busy, save } = useSave("site");
  const set = (k: string, val: unknown) => setV((o: any) => ({ ...o, [k]: val }));
  const bi = (k: string, label: string, type: FieldDef["type"] = "text"): FieldDef[] => [
    { k: `${k}_ar`, label: `${label} (${t("c.arabic")})`, type },
    { k: `${k}_en`, label: `${label} (${t("c.english")})`, type: type === "textarea" ? "textarea" : "ltr" },
  ];
  const groups: { title: string; fields: FieldDef[] }[] = [
    { title: t("set.general"), fields: [...bi("name", t("set.site_name")), ...bi("tagline", t("set.tagline")), ...bi("footer_about", t("set.footer_about"), "textarea"), { k: "logo_url", label: t("set.logo"), type: "image" }] },
    {
      title: t("w.contact_us"),
      fields: [
        { k: "phone", label: t("c.phone"), type: "ltr" }, { k: "phone2", label: t("set.phone2"), type: "ltr" },
        { k: "whatsapp", label: t("set.whatsapp"), type: "ltr" }, { k: "email", label: t("c.email"), type: "ltr" },
        ...bi("address", t("set.address"), "textarea"), ...bi("hours", t("set.hours")), { k: "map_embed", label: t("set.map"), type: "ltr" },
      ],
    },
    { title: t("set.social"), fields: ["facebook", "instagram", "youtube", "tiktok", "linkedin"].map((k) => ({ k, label: k, type: "ltr" as const })) },
    { title: t("set.currency"), fields: [...bi("currency", t("set.currency")), { k: "allow_applications", label: t("set.allow_apps"), type: "bool" }] },
  ];
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.title} className="card p-5">
          <h3 className="font-black mb-4">{g.title}</h3>
          <div className="grid sm:grid-cols-2 gap-4">
            {g.fields.map((f) => (
              <div key={f.k} className={f.type === "textarea" ? "" : ""}>
                {f.type === "bool" ? (
                  <label className="flex items-center gap-2 font-bold text-sm mt-7"><input type="checkbox" checked={!!v[f.k]} onChange={(e) => set(f.k, e.target.checked)} className="size-4" />{f.label}</label>
                ) : f.type === "image" ? (
                  <ImageField label={f.label} value={v[f.k] ?? ""} onChange={(x) => set(f.k, x)} />
                ) : (
                  <>
                    <label className="label">{f.label}</label>
                    {f.type === "textarea" ? (
                      <textarea className="input" rows={3} value={v[f.k] ?? ""} onChange={(e) => set(f.k, e.target.value)} />
                    ) : (
                      <input className="input" dir={f.type === "ltr" ? "ltr" : undefined} value={v[f.k] ?? ""} onChange={(e) => set(f.k, e.target.value)} />
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
      <SaveBar busy={busy} onClick={() => save(v)} />
    </div>
  );
}

// ------------------------------------------------------------ Theme
const PRESETS: { name: string; primary: string; secondary: string; accent: string }[] = [
  { name: "Sunrise Blue", primary: "#1d4ed8", secondary: "#f59e0b", accent: "#10b981" },
  { name: "Royal Teal", primary: "#0f766e", secondary: "#f97316", accent: "#6366f1" },
  { name: "Medical", primary: "#0891b2", secondary: "#22c55e", accent: "#f43f5e" },
  { name: "Purple Future", primary: "#7c3aed", secondary: "#fbbf24", accent: "#06b6d4" },
  { name: "Emerald", primary: "#047857", secondary: "#eab308", accent: "#2563eb" },
  { name: "Crimson", primary: "#be123c", secondary: "#f59e0b", accent: "#0ea5e9" },
  { name: "Navy Gold", primary: "#1e3a8a", secondary: "#d4a017", accent: "#14b8a6" },
  { name: "Sunset", primary: "#ea580c", secondary: "#facc15", accent: "#8b5cf6" },
];

export function ThemeEditor({ initial }: { initial: AllSettings["theme"] }) {
  const { t } = useI18n();
  const [v, setV] = useState<AllSettings["theme"]>(initial);
  const { busy, save } = useSave("theme");
  const set = (k: keyof AllSettings["theme"], val: any) => apply({ ...v, [k]: val });
  const apply = (next: AllSettings["theme"]) => {
    setV(next);
    // live preview
    const r = document.documentElement.style;
    const dark = document.documentElement.classList.contains("dark");
    r.setProperty("--primary", hexToRgb(next.primary));
    r.setProperty("--secondary", hexToRgb(next.secondary));
    r.setProperty("--accent", hexToRgb(next.accent));
    r.setProperty("--radius", `${next.radius}px`);
    r.setProperty("--bg", hexToRgb(dark ? next.dark_bg : next.light_bg));
    r.setProperty("--surface", hexToRgb(dark ? next.dark_surface : next.light_surface));
    r.setProperty("--fg", hexToRgb(dark ? next.dark_fg : next.light_fg));
  };
  const color = (k: keyof AllSettings["theme"], label: string) => (
    <div>
      <label className="label">{label}</label>
      <div className="flex gap-2">
        <input type="color" className="input w-16" value={String(v[k])} onChange={(e) => set(k, e.target.value)} />
        <input className="input font-mono" dir="ltr" value={String(v[k])} onChange={(e) => set(k, e.target.value)} />
      </div>
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="card p-5">
        <h3 className="font-black mb-4">{t("set.presets")}</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className="rounded-xl border border-border p-3 hover:border-primary text-start"
              onClick={() => apply({ ...v, primary: p.primary, secondary: p.secondary, accent: p.accent })}>
              <div className="flex gap-1 mb-2">
                {[p.primary, p.secondary, p.accent].map((c) => <span key={c} className="h-8 flex-1 rounded-lg" style={{ background: c }} />)}
              </div>
              <span className="text-xs font-bold">{p.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="card p-5 grid sm:grid-cols-3 gap-4">
        {color("primary", t("set.primary"))}
        {color("secondary", t("set.secondary"))}
        {color("accent", t("set.accent"))}
        <div>
          <label className="label">{t("set.radius")}</label>
          <input type="range" min={0} max={28} value={v.radius} onChange={(e) => set("radius", Number(e.target.value))} className="w-full" />
          <span className="text-sm font-bold">{v.radius}px</span>
        </div>
        <div>
          <label className="label">{t("set.default_mode")}</label>
          <select className="input" value={v.default_mode} onChange={(e) => set("default_mode", e.target.value)}>
            <option value="system">{t("set.mode_system")}</option>
            <option value="light">{t("c.light")}</option>
            <option value="dark">{t("c.dark")}</option>
          </select>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <div className="card p-5 space-y-4">
          <h3 className="font-black">☀️ {t("set.light_colors")}</h3>
          {color("light_bg", t("set.bg"))}
          {color("light_surface", t("set.surface"))}
          {color("light_fg", t("set.fg"))}
        </div>
        <div className="card p-5 space-y-4">
          <h3 className="font-black">🌙 {t("set.dark_colors")}</h3>
          {color("dark_bg", t("set.bg"))}
          {color("dark_surface", t("set.surface"))}
          {color("dark_fg", t("set.fg"))}
        </div>
      </div>
      <div className="card p-5 flex flex-wrap gap-3 items-center">
        <button className="btn-primary" type="button">Primary</button>
        <button className="btn-secondary" type="button">Secondary</button>
        <button className="btn-accent" type="button">Accent</button>
        <button className="btn-outline" type="button">Outline</button>
        <span className="text-2xl font-black gradient-text">الشروق فيوتشر</span>
      </div>
      <SaveBar busy={busy} onClick={() => save(v)} />
    </div>
  );
}

// ------------------------------------------------------------ Home sections
type FDef = { k: string; bi?: boolean; kind?: "text" | "textarea" | "image" | "icon" | "link" };
const SCHEMA: Record<SectionType, { fields: FDef[]; items?: FDef[] }> = {
  hero: { fields: [{ k: "badge", bi: true }, { k: "title", bi: true }, { k: "subtitle", bi: true, kind: "textarea" }, { k: "cta1_label", bi: true }, { k: "cta1_link", kind: "link" }, { k: "cta2_label", bi: true }, { k: "cta2_link", kind: "link" }, { k: "image", kind: "image" }] },
  stats: { fields: [], items: [{ k: "value" }, { k: "label", bi: true }] },
  programs: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }] },
  features: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }], items: [{ k: "icon", kind: "icon" }, { k: "title", bi: true }, { k: "text", bi: true, kind: "textarea" }] },
  about: { fields: [{ k: "title", bi: true }, { k: "text", bi: true, kind: "textarea" }, { k: "image", kind: "image" }], items: [{ k: "text", bi: true }] },
  text: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }, { k: "text", bi: true, kind: "textarea" }, { k: "image", kind: "image" }] },
  cta: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }, { k: "button_label", bi: true }, { k: "button_link", kind: "link" }] },
  testimonials: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }], items: [{ k: "name", bi: true }, { k: "role", bi: true }, { k: "text", bi: true, kind: "textarea" }] },
  faq: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }], items: [{ k: "q", bi: true }, { k: "a", bi: true, kind: "textarea" }] },
  contact: { fields: [{ k: "title", bi: true }, { k: "subtitle", bi: true }] },
};
const LABELS: Record<string, string> = {
  badge: "Badge / شارة", title: "c.title", subtitle: "c.subtitle", text: "c.text", image: "c.image", icon: "c.icon", value: "c.value",
  label: "c.label", cta1_label: "زر 1 / Button 1", cta1_link: "رابط زر 1 / Button 1 link", cta2_label: "زر 2 / Button 2", cta2_link: "رابط زر 2 / Button 2 link",
  button_label: "الزر / Button", button_link: "رابط الزر / Button link", name: "c.name", role: "الصفة / Role", q: "السؤال / Question", a: "الإجابة / Answer",
};

function Inputs({ defs, obj, onChange }: { defs: FDef[]; obj: Record<string, any>; onChange: (k: string, v: any) => void }) {
  const { t } = useI18n();
  const lbl = (k: string) => t(LABELS[k] ?? k);
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {defs.flatMap((d) => {
        if (d.kind === "image") return [<div key={d.k} className="sm:col-span-2"><ImageField label={lbl(d.k)} value={obj[d.k] ?? ""} onChange={(v) => onChange(d.k, v)} /></div>];
        if (d.kind === "icon")
          return [
            <div key={d.k} className="sm:col-span-2">
              <label className="label">{lbl(d.k)}</label>
              <IconPicker name="_icon" defaultValue={obj[d.k]} onChange={(v) => onChange(d.k, v)} />
            </div>,
          ];
        const keys = d.bi ? [`${d.k}_ar`, `${d.k}_en`] : [d.k];
        return keys.map((k) => (
          <div key={k} className={d.kind === "textarea" ? "" : ""}>
            <label className="label text-xs">{lbl(d.k)} {d.bi ? (k.endsWith("_ar") ? `(${t("c.arabic")})` : `(${t("c.english")})`) : ""}</label>
            {d.kind === "textarea" ? (
              <textarea className="input" rows={3} value={obj[k] ?? ""} onChange={(e) => onChange(k, e.target.value)} dir={k.endsWith("_en") ? "ltr" : undefined} />
            ) : (
              <input className="input" value={obj[k] ?? ""} onChange={(e) => onChange(k, e.target.value)} dir={k.endsWith("_en") || d.kind === "link" ? "ltr" : undefined} />
            )}
          </div>
        ));
      })}
    </div>
  );
}

export function HomeEditor({ initial }: { initial: HomeSection[] }) {
  const { t } = useI18n();
  const [list, setList] = useState<HomeSection[]>(initial);
  const [open, setOpen] = useState<string | null>(null);
  const [newType, setNewType] = useState<SectionType>("text");
  const { busy, save } = useSave("home");
  const upd = (i: number, s: HomeSection) => setList(list.map((x, j) => (j === i ? s : x)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const n = [...list];
    [n[i], n[j]] = [n[j], n[i]];
    setList(n);
  };
  return (
    <div className="space-y-3">
      {list.map((s, i) => {
        const sch = SCHEMA[s.type];
        const items: any[] = s.data.items ?? [];
        return (
          <div key={s.id} className={`card ${s.enabled ? "" : "opacity-60"}`}>
            <div className="flex items-center gap-2 p-3">
              <button type="button" className="flex-1 flex items-center gap-2 text-start font-black" onClick={() => setOpen(open === s.id ? null : s.id)}>
                <ChevronDown className={`size-4 transition ${open === s.id ? "rotate-180" : ""}`} />
                <span className="badge bg-primary/10 text-primary">{i + 1}</span>
                {t(`sec.${s.type}`)}
                <span className="text-muted font-normal text-sm truncate">{s.data.title_ar ?? ""}</span>
              </button>
              <button type="button" className="btn-ghost btn-sm" title={t("c.up")} onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
              <button type="button" className="btn-ghost btn-sm" title={t("c.down")} onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
              <button type="button" className="btn-ghost btn-sm" title={t("c.enabled")} onClick={() => upd(i, { ...s, enabled: !s.enabled })}>{s.enabled ? <Eye className="size-4" /> : <EyeOff className="size-4" />}</button>
              <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => confirm(t("c.confirm_delete")) && setList(list.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
            </div>
            {open === s.id && (
              <div className="border-t border-border p-4 space-y-4">
                {sch.fields.length > 0 && <Inputs defs={sch.fields} obj={s.data} onChange={(k, v) => upd(i, { ...s, data: { ...s.data, [k]: v } })} />}
                {sch.items && (
                  <div>
                    <p className="label">{t("c.items")}</p>
                    <div className="space-y-3">
                      {items.map((it, j) => (
                        <div key={j} className="rounded-xl border border-border p-3 bg-bg/40">
                          <div className="flex justify-between mb-2">
                            <span className="badge bg-border">{j + 1}</span>
                            <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => upd(i, { ...s, data: { ...s.data, items: items.filter((_, x) => x !== j) } })}><Trash2 className="size-4" /></button>
                          </div>
                          <Inputs defs={sch.items!} obj={it} onChange={(k, v) => upd(i, { ...s, data: { ...s.data, items: items.map((x, y) => (y === j ? { ...x, [k]: v } : x)) } })} />
                        </div>
                      ))}
                    </div>
                    <button type="button" className="btn-outline btn-sm mt-3" onClick={() => upd(i, { ...s, data: { ...s.data, items: [...items, {}] } })}><Plus className="size-4" />{t("set.add_item")}</button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className="card p-4 flex flex-wrap gap-2 items-end">
        <div>
          <label className="label">{t("set.section_type")}</label>
          <select className="input" value={newType} onChange={(e) => setNewType(e.target.value as SectionType)}>
            {Object.keys(SCHEMA).map((k) => <option key={k} value={k}>{t(`sec.${k}`)}</option>)}
          </select>
        </div>
        <button type="button" className="btn-outline" onClick={() => { const id = uid(); setList([...list, { id, type: newType, enabled: true, data: {} }]); setOpen(id); }}>
          <Plus className="size-4" />{t("set.add_section")}
        </button>
      </div>
      <SaveBar busy={busy} onClick={() => save({ sections: list })} />
    </div>
  );
}

// ------------------------------------------------------------ Nav
export function NavEditor({ initial }: { initial: AllSettings["nav"]["items"] }) {
  const { t } = useI18n();
  const [list, setList] = useState(initial);
  const { busy, save } = useSave("nav");
  const upd = (i: number, k: string, v: string) => setList(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div className="card p-5">
      <p className="text-sm text-muted mb-4">{t("set.nav_hint")}</p>
      <div className="space-y-2">
        {list.map((n, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-center">
            <input className="input col-span-6 sm:col-span-3" value={n.label_ar} onChange={(e) => upd(i, "label_ar", e.target.value)} placeholder="عربي" />
            <input className="input col-span-6 sm:col-span-3" value={n.label_en} onChange={(e) => upd(i, "label_en", e.target.value)} placeholder="English" dir="ltr" />
            <input className="input col-span-8 sm:col-span-4" value={n.href} onChange={(e) => upd(i, "href", e.target.value)} placeholder="/programs" dir="ltr" />
            <div className="col-span-4 sm:col-span-2 flex">
              <button type="button" className="btn-ghost btn-sm" onClick={() => { if (i > 0) { const c = [...list]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; setList(c); } }}><ArrowUp className="size-4" /></button>
              <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => setList(list.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
            </div>
          </div>
        ))}
      </div>
      <button type="button" className="btn-outline btn-sm mt-3" onClick={() => setList([...list, { label_ar: "", label_en: "", href: "/" }])}><Plus className="size-4" />{t("c.add")}</button>
      <SaveBar busy={busy} onClick={() => save({ items: list.filter((x) => x.href) })} />
    </div>
  );
}

// ------------------------------------------------------------ Interface texts
export function TextsEditor({ initial }: { initial: AllSettings["translations"] }) {
  const { t } = useI18n();
  const [v, setV] = useState(initial);
  const [q, setQ] = useState("");
  const { busy, save } = useSave("translations");
  const keys = useMemo(() => {
    const s = q.trim().toLowerCase();
    return Object.entries(DICT).filter(([k, [ar, en]]) => !s || k.includes(s) || ar.includes(q.trim()) || en.toLowerCase().includes(s) || (v.ar[k] ?? "").includes(q) || (v.en[k] ?? "").toLowerCase().includes(s));
  }, [q, v]);
  const set = (lang: "ar" | "en", k: string, val: string) => setV((o) => ({ ...o, [lang]: { ...o[lang], [k]: val } }));
  return (
    <div className="card p-5">
      <p className="text-sm text-muted mb-3">{t("set.texts_hint")}</p>
      <input className="input mb-4" placeholder={t("c.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="space-y-2 max-h-[65vh] overflow-y-auto pe-1">
        {keys.slice(0, 200).map(([k, [ar, en]]) => (
          <div key={k} className="grid sm:grid-cols-12 gap-2 items-center border-b border-border/60 pb-2">
            <code className="sm:col-span-2 text-[11px] text-muted" dir="ltr">{k}</code>
            <input className="input sm:col-span-5 py-2" placeholder={ar} value={v.ar[k] ?? ""} onChange={(e) => set("ar", k, e.target.value)} />
            <input className="input sm:col-span-5 py-2" placeholder={en} dir="ltr" value={v.en[k] ?? ""} onChange={(e) => set("en", k, e.target.value)} />
          </div>
        ))}
      </div>
      <SaveBar busy={busy} onClick={() => save(v)} />
    </div>
  );
}

// ------------------------------------------------------------ Finance & email
export function FinanceEditor({ initial }: { initial: AllSettings["finance"] }) {
  const { t } = useI18n();
  const toast = useToast();
  const [v, setV] = useState(initial);
  const [to, setTo] = useState("");
  const { busy, save } = useSave("finance");
  const bool = (k: keyof typeof v, label: string) => (
    <label className="flex items-center gap-2 font-bold text-sm"><input type="checkbox" className="size-4" checked={!!v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>
  );
  return (
    <div className="space-y-5">
      <div className="card p-5 space-y-4">
        {bool("student_email_on_order", t("set.student_email_order"))}
        {bool("student_email_on_payment", t("set.student_email_payment"))}
        {bool("staff_email_notifications", t("set.staff_emails"))}
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="label">{t("set.receipt_note")} ({t("c.arabic")})</label><input className="input" value={v.receipt_note_ar} onChange={(e) => setV({ ...v, receipt_note_ar: e.target.value })} /></div>
          <div><label className="label">{t("set.receipt_note")} ({t("c.english")})</label><input className="input" dir="ltr" value={v.receipt_note_en} onChange={(e) => setV({ ...v, receipt_note_en: e.target.value })} /></div>
        </div>
      </div>
      <div className="card p-5">
        <h3 className="font-black mb-3">{t("set.test_email")} (Gmail SMTP)</h3>
        <div className="flex gap-2">
          <input className="input" dir="ltr" type="email" placeholder="you@example.com" value={to} onChange={(e) => setTo(e.target.value)} />
          <button type="button" className="btn-outline" onClick={async () => { const r = await sendTestEmail(to); r.ok ? toast(r.message ?? "✓") : toast(r.error, "err"); }}>
            <Send className="size-4" />{t("c.submit")}
          </button>
        </div>
      </div>
      <SaveBar busy={busy} onClick={() => save(v)} />
    </div>
  );
}
