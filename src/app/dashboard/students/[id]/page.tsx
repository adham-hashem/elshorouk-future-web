import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Trash2, UserCheck, KeyRound, Printer, FileText, Phone, Mail, MapPin, ExternalLink, Receipt, Ban, Trash } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { admin } from "@/lib/supabase/server";
import { studentDocUrls } from "@/lib/docs";
import { filterOptions } from "@/lib/students-query";
import { ageFrom, cn, fmtDate, money, pick } from "@/lib/utils";
import { StatusBadge } from "@/components/badges";
import { ActionButton } from "@/components/ui";
import { EnrollButton, InstallmentForm, OrderButton, RecordPaymentButton, ConfirmOrderButton } from "@/components/finance-forms";
import { createStudentAccount, deleteStudent } from "@/app/actions/students";
import { cancelOrder, deleteInstallment, setEnrollmentStatus } from "@/app/actions/finance";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> };

export default async function StudentProfile({ params, searchParams }: Props) {
  const s = await requireStaff("students.view");
  const { t, locale, settings } = await getI18n();
  const { id } = await params;
  const tab = (await searchParams).tab ?? "info";
  const cur = locale === "ar" ? settings.site.currency_ar : settings.site.currency_en;
  const db = admin();
  const fin = s.perms.has("finance.view") || s.perms.has("payments.confirm");
  const canOrders = fin || s.perms.has("orders.create");
  const canActivity = s.perms.has("activity.view");
  const none = Promise.resolve({ data: [] as any[] });

  const [{ data: st }, { data: bal }, { data: enrollments }, { data: inst }, { data: orders }, { data: payments }, { data: activity }, opts, { data: prices }] =
    await Promise.all([
      db.from("students").select("*, intakes(name_ar,name_en,academic_years(name))").eq("id", id).maybeSingle(),
      fin ? db.from("student_balances").select("*").eq("student_id", id).maybeSingle() : Promise.resolve({ data: null }),
      db.from("enrollments").select("*, programs(name_ar,name_en), intakes(name_ar,name_en,academic_years(name))").eq("student_id", id).order("created_at"),
      canOrders ? db.from("installments").select("*").eq("student_id", id).order("kind", { ascending: false }).order("due_date", { nullsFirst: false }).order("seq") : none,
      canOrders ? db.from("payment_orders").select("*").eq("student_id", id).order("created_at", { ascending: false }) : none,
      fin ? db.from("payments").select("*").eq("student_id", id).order("received_at", { ascending: false }) : none,
      canActivity ? db.from("activity_log").select("*").eq("student_id", id).order("created_at", { ascending: false }).limit(100) : none,
      filterOptions(),
      db.from("program_prices").select("*"),
    ]);
  if (!st) notFound();
  const student = st as any;
  const b = (bal ?? { total_due: 0, total_paid: 0, remaining: 0, overdue: 0 }) as any;
  const docs = s.perms.has("students.documents") ? await studentDocUrls(student, opts.fields) : {};

  const userIds = new Set<string>();
  for (const o of (orders ?? []) as any[]) [o.created_by, o.confirmed_by].forEach((x) => x && userIds.add(x));
  for (const p of (payments ?? []) as any[]) p.received_by && userIds.add(p.received_by);
  const { data: people } = userIds.size ? await db.from("profiles").select("id,full_name").in("id", [...userIds]) : { data: [] };
  const who = (uid?: string) => ((people ?? []) as any[]).find((p) => p.id === uid)?.full_name ?? "—";

  const enMap = new Map(((enrollments ?? []) as any[]).map((e) => [e.id, e]));
  const items = ((inst ?? []) as any[]).map((i) => ({
    ...i,
    amount: Number(i.amount),
    paid_amount: Number(i.paid_amount),
    program: i.enrollment_id ? pick(enMap.get(i.enrollment_id)?.programs, "name", locale) : i.kind === "profile_fee" ? t("f.kind_profile_fee") : t("f.kind_other"),
  }));
  const today = new Date().toISOString().slice(0, 10);
  const name = locale === "en" && student.full_name_en ? student.full_name_en : student.full_name_ar;
  const age = ageFrom(student.birth_date);

  const tabs = [
    { k: "info", l: t("s.tab_info"), show: true },
    { k: "programs", l: `${t("s.tab_programs")} (${(enrollments ?? []).filter((e: any) => e.status !== "cancelled").length})`, show: true },
    { k: "finance", l: t("s.tab_finance"), show: fin },
    { k: "orders", l: `${t("s.tab_orders")} (${(orders ?? []).filter((o: any) => o.status === "pending").length})`, show: canOrders },
    { k: "activity", l: t("s.tab_activity"), show: canActivity },
  ].filter((x) => x.show);

  const Row = ({ k, v, ltr }: { k: string; v: React.ReactNode; ltr?: boolean }) => (
    <div className="py-2.5 border-b border-border/70 grid grid-cols-5 gap-3 text-sm">
      <dt className="col-span-2 text-muted font-semibold">{k}</dt>
      <dd className="col-span-3 font-bold break-words" dir={ltr ? "ltr" : undefined} style={ltr ? { textAlign: locale === "ar" ? "right" : "left" } : undefined}>{v || "—"}</dd>
    </div>
  );
  const docList = [
    ["photo_path", t("s.photo")],
    ["id_card_path", t("s.id_card")],
    ["birth_cert_path", t("s.birth_cert")],
    ["qualification_path", t("s.qualification_doc")],
    ...opts.fields.filter((f) => f.type === "image" || f.type === "file").map((f) => [`cf_${f.key}`, pick(f, "label", locale)]),
  ] as [string, string][];

  return (
    <div className="space-y-5">
      {/* ---------- header */}
      <div className="card overflow-hidden">
        <div className="h-24 bg-gradient-to-l from-primary via-primary to-secondary/80" />
        <div className="px-5 pb-5 -mt-12 flex flex-col md:flex-row md:items-end gap-4">
          <div className="size-28 rounded-2xl border-4 border-surface bg-surface overflow-hidden shadow-lg shrink-0">
            {docs.photo_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={docs.photo_path} alt="" className="size-full object-cover" />
            ) : (
              <div className="size-full grid place-items-center bg-gradient-to-br from-primary to-secondary text-white text-4xl font-black">{student.full_name_ar.charAt(0)}</div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-black">{name}</h1>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-sm">
              <span className="badge bg-primary/10 text-primary font-mono">{student.code}</span>
              <StatusBadge status={student.status} label={t(`s.st_${student.status}`)} />
              {student.intakes && <span className="badge bg-border text-fg">{pick(student.intakes, "name", locale)} · {student.intakes.academic_years?.name}</span>}
              {age !== null && <span className="text-muted">{age} {t("s.years_old")}</span>}
              {student.user_id && <span className="badge bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"><UserCheck className="size-3.5" />{t("s.has_account")}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Link href={`/dashboard/students/${id}/print`} target="_blank" className="btn-outline btn-sm"><Printer className="size-4" />{t("s.print_profile")}</Link>
            {s.perms.has("students.edit") && <Link href={`/dashboard/students/${id}/edit`} className="btn-outline btn-sm"><Pencil className="size-4" />{t("c.edit")}</Link>}
            {s.perms.has("students.account") && !student.user_id && (
              <ActionButton run={createStudentAccount.bind(null, id)} className="btn-outline btn-sm" confirm={student.email ? `${t("s.create_account")} → ${student.email}` : undefined}>
                <KeyRound className="size-4" />{t("s.create_account")}
              </ActionButton>
            )}
            {s.perms.has("students.delete") && (
              <ActionButton run={deleteStudent.bind(null, id)} className="btn-danger btn-sm" confirm={t("c.confirm_delete")} redirectTo="/dashboard/students">
                <Trash2 className="size-4" />
              </ActionButton>
            )}
          </div>
        </div>
        {fin && (
          <div className="grid grid-cols-2 md:grid-cols-4 border-t border-border">
            {[
              [t("f.total_due"), b.total_due, "text-fg"],
              [t("f.total_paid"), b.total_paid, "text-emerald-600"],
              [t("f.remaining"), b.remaining, "text-amber-600"],
              [t("f.overdue"), b.overdue, "text-rose-600"],
            ].map(([l, v, c], i) => (
              <div key={i} className="p-4 text-center border-e border-border last:border-e-0">
                <p className="text-xs text-muted font-semibold">{l}</p>
                <p className={cn("text-lg font-black", c as string)}>{money(v as number, locale, cur)}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---------- tabs */}
      <div className="flex gap-1 overflow-x-auto card p-1.5 no-print">
        {tabs.map((x) => (
          <Link key={x.k} href={`?tab=${x.k}`} className={cn("px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap", tab === x.k ? "bg-primary text-white" : "hover:bg-primary/10")}>
            {x.l}
          </Link>
        ))}
      </div>

      {tab === "info" && (
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="card p-5 lg:col-span-2">
            <h2 className="font-black mb-2">{t("s.basic")}</h2>
            <dl>
              <Row k={t("s.name_ar")} v={student.full_name_ar} />
              <Row k={t("s.name_en")} v={student.full_name_en} />
              <Row k={t("s.national_id")} v={<span className="font-mono">{student.national_id}</span>} ltr />
              <Row k={t("s.birth_date")} v={fmtDate(student.birth_date, locale)} />
              <Row k={t("s.age")} v={age !== null ? `${age} ${t("s.years_old")}` : null} />
              <Row k={t("s.gender")} v={student.gender ? t(`s.${student.gender}`) : null} />
              <Row k={t("s.governorate")} v={student.governorate} />
              <Row k={t("s.qualification")} v={student.qualification} />
              {opts.fields.filter((f) => !["image", "file"].includes(f.type)).map((f) => (
                <Row key={f.id} k={pick(f, "label", locale)} v={f.type === "checkbox" ? (student.custom_data?.[f.key] ? t("c.yes") : t("c.no")) : student.custom_data?.[f.key]} />
              ))}
              <Row k={t("c.created_at")} v={fmtDate(student.created_at, locale, true)} />
              <Row k={t("c.notes")} v={student.notes} />
            </dl>
          </div>
          <div className="space-y-5">
            <div className="card p-5">
              <h2 className="font-black mb-3">{t("s.contact")}</h2>
              <ul className="space-y-3 text-sm">
                <li className="flex gap-2 items-center"><Phone className="size-4 text-primary" /><span className="text-muted">{t("s.phone")}:</span><a href={`tel:${student.phone}`} dir="ltr" className="font-bold">{student.phone}</a></li>
                <li className="flex gap-2 items-center"><Phone className="size-4 text-secondary" /><span className="text-muted">{t("s.guardian_phone")}:</span><a href={`tel:${student.guardian_phone}`} dir="ltr" className="font-bold">{student.guardian_phone || "—"}</a></li>
                {student.guardian_name && <li className="ps-6 text-muted">{t("s.guardian_name")}: <b className="text-fg">{student.guardian_name}</b></li>}
                <li className="flex gap-2 items-center"><Mail className="size-4 text-primary" /><span className="font-bold break-all">{student.email || "—"}</span></li>
                <li className="flex gap-2"><MapPin className="size-4 text-primary shrink-0 mt-0.5" /><span className="font-bold whitespace-pre-line">{student.address || "—"}</span></li>
              </ul>
            </div>
            {s.perms.has("students.documents") && (
              <div className="card p-5">
                <h2 className="font-black mb-3">{t("s.documents")}</h2>
                <div className="grid grid-cols-2 gap-3">
                  {docList.map(([k, l]) => (
                    <div key={k} className="rounded-xl border border-border overflow-hidden">
                      {docs[k] ? (
                        <a href={docs[k]!} target="_blank" rel="noreferrer" className="block group">
                          {/\.(pdf|docx?)$/i.test(String(k.startsWith("cf_") ? student.custom_data?.[k.slice(3)] : student[k])) ? (
                            <div className="h-24 grid place-items-center bg-primary/5"><FileText className="size-10 text-primary" /></div>
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={docs[k]!} alt="" className="h-24 w-full object-cover group-hover:opacity-80" />
                          )}
                          <p className="p-2 text-xs font-bold flex items-center gap-1">{l}<ExternalLink className="size-3" /></p>
                        </a>
                      ) : (
                        <>
                          <div className="h-24 grid place-items-center bg-bg text-muted text-xs">{t("s.file_missing")}</div>
                          <p className="p-2 text-xs font-bold text-muted">{l}</p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "programs" && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between p-4">
            <h2 className="font-black">{t("e.title")}</h2>
            {s.perms.has("enrollments.manage") && (
              <EnrollButton studentId={id} programs={opts.programs.map((p) => ({ ...p, active: true }))} intakes={opts.intakes} prices={(prices ?? []) as any[]} defaultIntake={student.intake_id} />
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>{t("e.program")}</th><th>{t("e.intake")}</th><th>{t("e.price")}</th><th>{t("e.discount")}</th><th>{t("e.net")}</th><th>{t("c.status")}</th><th>{t("c.date")}</th><th /></tr>
              </thead>
              <tbody>
                {((enrollments ?? []) as any[]).map((e) => (
                  <tr key={e.id}>
                    <td className="font-bold">{pick(e.programs, "name", locale)}</td>
                    <td>{pick(e.intakes, "name", locale)} · {e.intakes?.academic_years?.name}</td>
                    <td>{money(e.price, locale, cur)}</td>
                    <td>{money(e.discount, locale, cur)}</td>
                    <td className="font-bold">{money(Number(e.price) - Number(e.discount), locale, cur)}</td>
                    <td><StatusBadge status={e.status} label={t(`e.st_${e.status}`)} /></td>
                    <td className="text-xs text-muted">{fmtDate(e.created_at, locale)}</td>
                    <td className="whitespace-nowrap">
                      {s.perms.has("enrollments.manage") && e.status === "active" && (
                        <div className="flex gap-1">
                          <ActionButton run={setEnrollmentStatus.bind(null, e.id, "completed")} className="btn-ghost btn-sm">{t("e.st_completed")}</ActionButton>
                          <ActionButton run={setEnrollmentStatus.bind(null, e.id, "cancelled")} confirm={t("e.cancel_confirm")} className="btn-ghost btn-sm text-rose-600">{t("e.cancel")}</ActionButton>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!enrollments?.length && <p className="py-12 text-center text-muted">{t("e.none")}</p>}
        </div>
      )}

      {tab === "finance" && fin && (
        <div className="space-y-5">
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4">
              <h2 className="font-black">{t("e.installments")}</h2>
              <div className="flex flex-wrap gap-2 no-print">
                {s.perms.has("orders.create") && <OrderButton studentId={id} items={items} />}
                {s.perms.has("payments.confirm") && <RecordPaymentButton studentId={id} items={items} />}
                {s.perms.has("installments.manage") && (
                  <InstallmentForm studentId={id} enrollments={((enrollments ?? []) as any[]).filter((e) => e.status !== "cancelled").map((e) => ({ id: e.id, name: pick(e.programs, "name", locale) }))} />
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>{t("f.installment")}</th><th>{t("e.program")}</th><th>{t("f.due_date")}</th><th>{t("c.amount")}</th><th>{t("f.paid_amount")}</th><th>{t("f.remaining")}</th><th>{t("c.status")}</th><th /></tr>
                </thead>
                <tbody>
                  {items.map((i) => {
                    const overdue = i.status !== "paid" && i.due_date && i.due_date < today;
                    return (
                      <tr key={i.id} className={overdue ? "bg-rose-500/5" : ""}>
                        <td className="font-bold">{pick(i, "name", locale)}</td>
                        <td className="text-muted">{i.program}</td>
                        <td className={overdue ? "text-rose-600 font-bold" : ""}>{fmtDate(i.due_date, locale)}</td>
                        <td>{money(i.amount, locale, cur)}</td>
                        <td className="text-emerald-600 font-semibold">{money(i.paid_amount, locale, cur)}</td>
                        <td className="font-bold">{money(i.amount - i.paid_amount, locale, cur)}</td>
                        <td>
                          <StatusBadge status={overdue ? "overdue" : i.status} label={overdue ? t("f.overdue") : t(`f.st_${i.status}`)} />
                        </td>
                        <td className="whitespace-nowrap">
                          {s.perms.has("installments.manage") && (
                            <div className="flex">
                              <InstallmentForm studentId={id} item={i} />
                              {i.paid_amount === 0 && (
                                <ActionButton run={deleteInstallment.bind(null, i.id)} confirm={t("c.confirm_delete")} className="btn-ghost btn-sm text-rose-600"><Trash className="size-4" /></ActionButton>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {items.length > 0 && (
                  <tfoot>
                    <tr className="font-black bg-bg/60">
                      <td colSpan={3}>{t("c.total")}</td>
                      <td>{money(b.total_due, locale, cur)}</td>
                      <td className="text-emerald-600">{money(b.total_paid, locale, cur)}</td>
                      <td className="text-amber-600">{money(b.remaining, locale, cur)}</td>
                      <td colSpan={2} />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
            {items.length === 0 && <p className="py-12 text-center text-muted">{t("f.no_dues")}</p>}
          </div>

          <div className="card overflow-hidden">
            <h2 className="font-black p-4">{t("f.payments")}</h2>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>{t("f.receipt_no")}</th><th>{t("c.date")}</th><th>{t("c.amount")}</th><th>{t("f.method")}</th><th>{t("f.paid_items")}</th><th>{t("f.received_by")}</th><th /></tr>
                </thead>
                <tbody>
                  {((payments ?? []) as any[]).map((p) => (
                    <tr key={p.id} className={p.voided ? "opacity-50 line-through" : ""}>
                      <td className="font-mono font-bold">#{p.receipt_no}</td>
                      <td className="text-xs">{fmtDate(p.received_at, locale, true)}</td>
                      <td className="font-bold text-emerald-600">{money(p.amount, locale, cur)}</td>
                      <td>{t(`f.m_${p.method}`)}</td>
                      <td className="text-xs">
                        {(p.allocations ?? []).map((a: any) => {
                          const it = items.find((x) => x.id === a.installment_id);
                          return <div key={a.installment_id}>{it ? pick(it, "name", locale) : "—"}: {money(a.amount, locale)}</div>;
                        })}
                      </td>
                      <td className="text-xs">{who(p.received_by)}</td>
                      <td>
                        <Link href={`/dashboard/payments/${p.id}`} className="btn-ghost btn-sm"><Receipt className="size-4" /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!payments?.length && <p className="py-10 text-center text-muted">{t("f.no_payments")}</p>}
          </div>
        </div>
      )}

      {tab === "orders" && canOrders && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between p-4">
            <h2 className="font-black">{t("s.tab_orders")}</h2>
            {s.perms.has("orders.create") && <OrderButton studentId={id} items={items} />}
          </div>
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr><th>{t("f.order_no")}</th><th>{t("c.date")}</th><th>{t("c.amount")}</th><th>{t("f.paid_items")}</th><th>{t("f.issued_by")}</th><th>{t("c.status")}</th><th /></tr>
              </thead>
              <tbody>
                {((orders ?? []) as any[]).map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono font-bold">#{o.number}</td>
                    <td className="text-xs">{fmtDate(o.created_at, locale, true)}</td>
                    <td className="font-bold">{money(o.amount, locale, cur)}</td>
                    <td className="text-xs">{(o.installment_ids ?? []).map((x: string) => { const it = items.find((i) => i.id === x); return it ? pick(it, "name", locale) : null; }).filter(Boolean).join("، ")}</td>
                    <td className="text-xs">{who(o.created_by)}{o.confirmed_by && <div className="text-muted">{t("f.confirmed_by")}: {who(o.confirmed_by)}</div>}</td>
                    <td><StatusBadge status={o.status} label={t(`f.o_${o.status}`)} /></td>
                    <td className="whitespace-nowrap">
                      <div className="flex gap-1">
                        {o.status === "pending" && s.perms.has("payments.confirm") && (
                          <ConfirmOrderButton order={{ id: o.id, number: o.number, amount: Number(o.amount), student: name }} />
                        )}
                        {o.status === "pending" && s.perms.has("orders.cancel") && (
                          <ActionButton run={cancelOrder.bind(null, o.id)} prompt={t("f.void_reason")} className="btn-ghost btn-sm text-rose-600"><Ban className="size-4" /></ActionButton>
                        )}
                        {o.payment_id && <Link href={`/dashboard/payments/${o.payment_id}`} className="btn-ghost btn-sm"><Receipt className="size-4" /></Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!orders?.length && <p className="py-12 text-center text-muted">{t("f.no_orders")}</p>}
        </div>
      )}

      {tab === "activity" && canActivity && (
        <div className="card p-5">
          <ol className="relative border-s-2 border-border ms-3 space-y-5">
            {((activity ?? []) as any[]).map((a) => (
              <li key={a.id} className="ms-5">
                <span className="absolute -start-[9px] mt-1.5 size-4 rounded-full bg-primary ring-4 ring-surface" />
                <p className="font-bold text-sm">{a.details?.summary ?? a.action}</p>
                <p className="text-xs text-muted">{a.actor_name ?? "—"} · {fmtDate(a.created_at, locale, true)}</p>
              </li>
            ))}
          </ol>
          {!activity?.length && <p className="py-10 text-center text-muted">{t("c.no_results")}</p>}
        </div>
      )}
    </div>
  );
}
