import Link from "next/link";
import { getI18n } from "@/lib/i18n-server";
import { api } from "@/lib/api";
import { pick } from "@/lib/utils";
import { LecturePlayer } from "./player";

export default async function LecturesPage() {
  const { t, locale } = await getI18n();
  const r = await api<{ st: any; programs: any[] }>("/data/my-subjects");
  if (!r.st) return <div className="card p-10 text-center text-muted font-bold">{t("po.no_student")}</div>;
  const distance = r.st.study_mode === "distance";
  const mark = `${r.st.full_name_ar} · ${r.st.phone}`;
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-black flex-1">{t("sub.portal_title")}</h1>
        <Link href="/portal" className="btn-outline btn-sm">{t("c.back")}</Link>
      </div>
      {!distance && <p className="text-sm text-muted">{t("sub.distance_only")}</p>}
      {r.programs.every((p) => !p.subjects.length) && <div className="card p-8 text-center text-muted">{t("sub.no_subjects")}</div>}
      {r.programs.map((p) => p.subjects.length > 0 && (
        <section key={p.id} className="card p-4 space-y-3">
          <h2 className="font-black">{pick(p, "name", locale)}</h2>
          {p.subjects.map((s: any) => (
            <div key={s.id} className="space-y-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="font-bold">{pick(s, "name", locale)}</h3>
                {s.schedule && <span className="badge bg-primary/10 text-primary">{s.schedule}</span>}
              </div>
              {distance && ((s.lectures ?? []).length ? (s.lectures as any[]).map((l) => <LecturePlayer key={l.id} id={l.youtube_id} title={l.title} mark={mark} />) : <p className="text-xs text-muted">{t("sub.no_lectures")}</p>)}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
