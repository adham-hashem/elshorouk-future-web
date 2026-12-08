"use client";
import { useMemo, useState } from "react";
import { Plus, Trash2, Wand2, FileCheck2, BadgeDollarSign, Pencil, GraduationCap } from "lucide-react";
import { ActionForm, Field, Modal, SubmitButton } from "./ui";
import { useI18n } from "./providers";
import { createOrder, confirmOrder, enrollStudent, recordPayment, saveInstallment } from "@/app/actions/finance";
import { installmentName } from "@/lib/ordinals";
import { money, pick } from "@/lib/utils";

export type PlanRow = { name_ar: string; name_en: string; amount: number; due_date: string | null; refundable?: string };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Editable installment plan (used for program price templates and for enrollments). */
export function PlanEditor({ rows, setRows, total }: { rows: PlanRow[]; setRows: (r: PlanRow[]) => void; total?: number }) {
  const { t, locale, currency } = useI18n();
  const [parts, setParts] = useState(rows.length || 3);
  const [down, setDown] = useState(0);
  const sum = r2(rows.reduce((a, r) => a + Number(r.amount || 0), 0));
  const split = () => {
    if (total === undefined) return;
    const n = Math.max(1, parts);
    const dp = Math.min(Math.max(0, down), total);
    const rest = r2(total - dp);
    const each = Math.floor((rest / n) * 100) / 100;
    const today = new Date();
    const list: PlanRow[] = Array.from({ length: n }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth() + i + (dp > 0 ? 1 : 0), Math.min(today.getDate(), 28));
      return {
        ...installmentName(i + 1),
        amount: i === n - 1 ? r2(rest - each * (n - 1)) : each,
        due_date: d.toISOString().slice(0, 10),
      };
    });
    if (dp > 0) list.unshift({ name_ar: "المقدم", name_en: "Down payment", amount: dp, due_date: today.toISOString().slice(0, 10), refundable: "non_after_start" });
    setRows(list);
  };
  const upd = (i: number, k: keyof PlanRow, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: k === "amount" ? Number(v) : v || null } : r)));

  return (
    <div className="space-y-3">
      {total !== undefined && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">{t("e.split")}</span>
          <input type="number" min={1} max={24} value={parts} onChange={(e) => setParts(Number(e.target.value))} className="input w-20 py-1.5" />
          <span>{t("e.parts")}</span>
          <span className="font-semibold ms-2">{t("e.down")}</span>
          <input type="number" min={0} step="0.01" value={down} onChange={(e) => setDown(Number(e.target.value) || 0)} className="input w-28 py-1.5" />
          <button type="button" className="btn-outline btn-sm" onClick={split}><Wand2 className="size-4" />{t("c.done")}</button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setRows([{ name_ar: "دفعة واحدة", name_en: "Single payment", amount: total, due_date: new Date().toISOString().slice(0, 10) }])}>
            {t("e.one_payment")}
          </button>
        </div>
      )}
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-12 gap-2 items-center">
            <input className="input col-span-6 sm:col-span-2 py-2" value={r.name_ar} onChange={(e) => upd(i, "name_ar", e.target.value)} placeholder="الاسم" />
            <input className="input col-span-6 sm:col-span-2 py-2" value={r.name_en} onChange={(e) => upd(i, "name_en", e.target.value)} placeholder="Name" dir="ltr" />
            <input className="input col-span-5 sm:col-span-2 py-2" type="number" step="0.01" min={0} value={r.amount} onChange={(e) => upd(i, "amount", e.target.value)} />
            <input className="input col-span-6 sm:col-span-2 py-2" type="date" value={r.due_date ?? ""} onChange={(e) => upd(i, "due_date", e.target.value)} />
            <select className="input col-span-6 sm:col-span-3 py-2 text-xs" value={r.refundable ?? "refundable"} onChange={(e) => upd(i, "refundable", e.target.value)}>
              <option value="refundable">{t("f.refundable")}</option>
              <option value="non_after_file">{t("f.refund_non_after_file")}</option>
              <option value="non_after_start">{t("f.refund_non_after_start")}</option>
            </select>
            <button type="button" className="btn-ghost btn-sm text-rose-600 col-span-1" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Trash2 className="size-4" /></button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <button type="button" className="btn-outline btn-sm" onClick={() => setRows([...rows, { ...installmentName(rows.length + 1), amount: 0, due_date: null }])}>
          <Plus className="size-4" />{t("e.add_row")}
        </button>
        <span className={`text-sm font-bold ${total !== undefined && Math.abs(sum - total) > 0.01 ? "text-rose-600" : "text-emerald-600"}`}>
          {t("c.total")}: {money(sum, locale, currency)}{total !== undefined && ` / ${money(total, locale, currency)}`}
        </span>
      </div>
    </div>
  );
}

export function EnrollButton({ studentId, programs, intakes, prices, defaultIntake, certType }: { studentId: string; programs: any[]; intakes: any[]; prices: any[]; defaultIntake?: string | null; certType?: string }) {
  const { t, locale, currency } = useI18n();
  const [program, setProgram] = useState("");
  const [intake, setIntake] = useState(defaultIntake ?? "");
  const [discount, setDiscount] = useState(0);
  const [rows, setRows] = useState<PlanRow[]>([]);
  const price = useMemo(() => prices.find((p) => p.program_id === program && p.intake_id === intake), [prices, program, intake]);
  const gross = Number(price?.price ?? 0);
  const net = r2(gross - discount);
  const equiv = certType === "preparatory" ? Number(price?.equivalence_prep ?? 0) : certType === "primary" ? Number(price?.equivalence_primary ?? 0) : 0;
  const loadTemplate = (p: any, disc = discount) => {
    const tpl = (p?.installments ?? []) as PlanRow[];
    const g = Number(p?.price ?? 0);
    const n = r2(g - disc);
    if (!tpl.length) return setRows(n > 0 ? [{ name_ar: "دفعة واحدة", name_en: "Single payment", amount: n, due_date: new Date().toISOString().slice(0, 10) }] : []);
    // scale template to net (after discount)
    const ratio = g > 0 ? n / g : 0;
    const scaled = tpl.map((r) => ({ ...r, amount: Math.floor(Number(r.amount) * ratio * 100) / 100 }));
    const diff = r2(n - scaled.reduce((a, r) => a + r.amount, 0));
    if (scaled.length) scaled[scaled.length - 1].amount = r2(scaled[scaled.length - 1].amount + diff);
    setRows(scaled);
  };
  const pick2 = (pid: string, iid: string) => {
    const p = prices.find((x) => x.program_id === pid && x.intake_id === iid);
    loadTemplate(p);
  };

  return (
    <Modal
      wide
      title={t("e.add")}
      trigger={(open) => <button className="btn-primary btn-sm" onClick={open}><GraduationCap className="size-4" />{t("e.add")}</button>}
    >
      {(close) => (
        <ActionForm action={enrollStudent} onSuccess={close} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <input type="hidden" name="plan" value={JSON.stringify(rows)} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t("e.program")}>
              <select name="program_id" required className="input" value={program} onChange={(e) => { setProgram(e.target.value); pick2(e.target.value, intake); }}>
                <option value="">{t("c.select")}</option>
                {programs.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{pick(p, "name", locale)}</option>)}
              </select>
            </Field>
            <Field label={t("e.intake")}>
              <select name="intake_id" required className="input" value={intake} onChange={(e) => { setIntake(e.target.value); pick2(program, e.target.value); }}>
                <option value="">{t("c.select")}</option>
                {intakes.map((i) => <option key={i.id} value={i.id}>{pick(i, "name", locale)} — {i.academic_years?.name}</option>)}
              </select>
            </Field>
          </div>
          {program && intake && !price && <p className="rounded-xl bg-rose-500/10 text-rose-600 p-3 text-sm font-bold">{t("e.no_price")}</p>}
          {price && (
            <>
              <div className="grid sm:grid-cols-3 gap-4 items-end">
                <Field label={t("e.price")}><div className="input bg-bg font-bold">{money(gross, locale, currency)}</div></Field>
                <Field label={t("e.discount")}>
                  <input name="discount" type="number" min={0} max={gross} step="0.01" value={discount} className="input"
                    onChange={(e) => { const d = Number(e.target.value) || 0; setDiscount(d); loadTemplate(price, d); }} />
                </Field>
                <Field label={t("e.net")}><div className="input bg-primary/10 text-primary font-black">{money(net, locale, currency)}</div></Field>
              </div>
              {equiv > 0 && (
                <p className="rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400 p-3 text-sm font-bold">
                  {t(certType === "primary" ? "p.equiv_primary" : "p.equiv_prep")}: {money(equiv, locale, currency)} — {t("e.equiv_note")}
                </p>
              )}
              <div>
                <p className="label">{t("e.installments")}</p>
                <PlanEditor rows={rows} setRows={setRows} total={net} />
              </div>
              <Field label={t("c.notes")}><input name="notes" className="input" /></Field>
              <SubmitButton>{t("e.add")}</SubmitButton>
            </>
          )}
        </ActionForm>
      )}
    </Modal>
  );
}

type Inst = { id: string; name_ar: string; name_en: string; amount: number; paid_amount: number; due_date: string | null; status: string; program?: string };

export function OrderButton({ studentId, items, label }: { studentId: string; items: Inst[]; label?: string }) {
  const { t, locale, currency } = useI18n();
  const open = items.filter((i) => i.status !== "paid");
  const [all, setAll] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const total = r2((all ? open : open.filter((i) => sel.includes(i.id))).reduce((a, i) => a + Number(i.amount) - Number(i.paid_amount), 0));
  return (
    <Modal title={t("f.issue_order")} trigger={(o) => <button className="btn-secondary btn-sm" onClick={o} disabled={!open.length}><FileCheck2 className="size-4" />{label ?? t("f.issue_order")}</button>}>
      {(close) => (
        <ActionForm action={createOrder} onSuccess={close} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <label className="flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 font-bold cursor-pointer">
            <input type="checkbox" name="pay_all" checked={all} onChange={(e) => setAll(e.target.checked)} className="size-4" />
            {t("f.pay_all")}
          </label>
          {!all && (
            <div>
              <p className="label">{t("f.select_items")}</p>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {open.map((i) => (
                  <label key={i.id} className="flex items-center gap-3 rounded-xl border border-border p-3 cursor-pointer hover:bg-primary/5">
                    <input type="checkbox" name="installment_ids" value={i.id} checked={sel.includes(i.id)}
                      onChange={(e) => setSel(e.target.checked ? [...sel, i.id] : sel.filter((x) => x !== i.id))} className="size-4" />
                    <span className="flex-1">
                      <span className="block font-bold text-sm">{pick(i as any, "name", locale)} {i.program && <span className="text-muted font-normal">· {i.program}</span>}</span>
                      <span className="block text-xs text-muted">{i.due_date ?? ""}</span>
                    </span>
                    <span className="font-bold text-sm">{money(Number(i.amount) - Number(i.paid_amount), locale, currency)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label={t("f.amount_custom")} hint={`${t("c.total")}: ${money(total, locale, currency)}`}>
              <input name="amount" type="number" min={0} max={total} step="0.01" className="input" placeholder={String(total)} />
            </Field>
            <Field label={t("c.notes")}><input name="notes" className="input" /></Field>
          </div>
          <SubmitButton disabled={total <= 0}>{t("f.issue_order")} — {money(total, locale, currency)}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

function MethodFields() {
  const { t } = useI18n();
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <Field label={t("f.method")}>
        <select name="method" className="input">
          {["cash", "card", "bank_transfer", "wallet", "other"].map((m) => <option key={m} value={m}>{t(`f.m_${m}`)}</option>)}
        </select>
      </Field>
      <Field label={t("f.reference")}><input name="reference" className="input" dir="ltr" /></Field>
      <Field label={t("c.notes")} className="sm:col-span-2"><input name="notes" className="input" /></Field>
    </div>
  );
}

export function ConfirmOrderButton({ order }: { order: { id: string; number: number; amount: number; student: string } }) {
  const { t, locale, currency } = useI18n();
  return (
    <Modal title={`${t("f.confirm_payment")} — #${order.number}`} trigger={(o) => <button className="btn-accent btn-sm" onClick={o}><BadgeDollarSign className="size-4" />{t("f.confirm_payment")}</button>}>
      {(close) => (
        <ActionForm action={confirmOrder} onSuccess={close} redirectTo={(id) => `/dashboard/payments/${id}`} className="space-y-4">
          <input type="hidden" name="order_id" value={order.id} />
          <div className="rounded-xl bg-emerald-500/10 p-4">
            <p className="text-sm text-muted">{order.student}</p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400">{money(order.amount, locale, currency)}</p>
          </div>
          <MethodFields />
          <SubmitButton className="w-full">{t("f.confirm_payment")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

export function RecordPaymentButton({ studentId, items }: { studentId: string; items: Inst[] }) {
  const { t, locale, currency } = useI18n();
  const open = items.filter((i) => i.status !== "paid");
  const [sel, setSel] = useState<string[]>([]);
  const max = r2((sel.length ? open.filter((i) => sel.includes(i.id)) : open).reduce((a, i) => a + Number(i.amount) - Number(i.paid_amount), 0));
  const [amount, setAmount] = useState<number | "">("");
  return (
    <Modal title={t("f.record_payment")} trigger={(o) => <button className="btn-accent btn-sm" onClick={o} disabled={!open.length}><BadgeDollarSign className="size-4" />{t("f.record_payment")}</button>}>
      {(close) => (
        <ActionForm action={recordPayment} onSuccess={close} redirectTo={(id) => `/dashboard/payments/${id}`} className="space-y-4">
          <input type="hidden" name="student_id" value={studentId} />
          <div>
            <p className="label">{t("f.select_items")} <span className="text-muted font-normal">({t("c.optional")})</span></p>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {open.map((i) => (
                <label key={i.id} className="flex items-center gap-3 rounded-xl border border-border p-2.5 cursor-pointer hover:bg-primary/5 text-sm">
                  <input type="checkbox" name="installment_ids" value={i.id} checked={sel.includes(i.id)} onChange={(e) => setSel(e.target.checked ? [...sel, i.id] : sel.filter((x) => x !== i.id))} />
                  <span className="flex-1 font-semibold">{pick(i as any, "name", locale)} {i.program && <span className="text-muted font-normal">· {i.program}</span>}</span>
                  <span className="font-bold">{money(Number(i.amount) - Number(i.paid_amount), locale, currency)}</span>
                </label>
              ))}
            </div>
          </div>
          <Field label={t("c.amount")} hint={`${t("f.remaining")}: ${money(max, locale, currency)}`}>
            <div className="flex gap-2">
              <input name="amount" type="number" min={0.01} max={max} step="0.01" required className="input" value={amount} onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))} />
              <button type="button" className="btn-outline" onClick={() => setAmount(max)}>{t("c.all")}</button>
            </div>
          </Field>
          <MethodFields />
          <SubmitButton className="w-full">{t("f.record_payment")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}

export function InstallmentForm({ studentId, enrollments, item }: { studentId: string; enrollments?: { id: string; name: string }[]; item?: Inst }) {
  const { t } = useI18n();
  return (
    <Modal
      title={item ? t("f.edit_item") : t("f.add_item")}
      trigger={(o) =>
        item ? (
          <button className="btn-ghost btn-sm" onClick={o} title={t("c.edit")}><Pencil className="size-4" /></button>
        ) : (
          <button className="btn-outline btn-sm" onClick={o}><Plus className="size-4" />{t("f.add_item")}</button>
        )
      }
    >
      {(close) => (
        <ActionForm action={saveInstallment} onSuccess={close} className="grid sm:grid-cols-2 gap-4">
          {item && <input type="hidden" name="id" value={item.id} />}
          <input type="hidden" name="student_id" value={studentId} />
          {!item && enrollments && (
            <Field label={t("e.program")} className="sm:col-span-2">
              <select name="enrollment_id" className="input">
                <option value="">{t("f.kind_other")}</option>
                {enrollments.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </Field>
          )}
          <Field label={`${t("c.name")} (${t("c.arabic")})`}><input name="name_ar" defaultValue={item?.name_ar} required className="input" /></Field>
          <Field label={`${t("c.name")} (${t("c.english")})`}><input name="name_en" defaultValue={item?.name_en} className="input" dir="ltr" /></Field>
          <Field label={t("c.amount")}><input name="amount" type="number" step="0.01" min={0} defaultValue={item?.amount} required className="input" /></Field>
          <Field label={t("f.due_date")}><input name="due_date" type="date" defaultValue={item?.due_date ?? ""} className="input" /></Field>
          <SubmitButton className="sm:col-span-2">{t("c.save")}</SubmitButton>
        </ActionForm>
      )}
    </Modal>
  );
}
