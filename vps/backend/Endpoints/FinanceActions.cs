using System.Text.Json;
using System.Text.Json.Nodes;
using Elshorouk.Api.Core;
using Npgsql;

namespace Elshorouk.Api.Endpoints;

public static class FinanceActions
{
    sealed record PlanItem(string? name_ar, string? name_en, decimal amount, string? due_date, string? refundable = null);
    static readonly string[] Refund = ["refundable", "non_after_file", "non_after_start"];

    static readonly string[] Methods = ["cash", "card", "bank_transfer", "wallet", "other"];

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/actions").DisableAntiforgery();

        // ------------------------------------------------------------ enrollments
        g.MapPost("/enroll", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("enrollments.manage");
            var studentId = f.Id("student_id");
            var programId = f.Id("program_id");
            var intakeId = f.Id("intake_id");
            var discount = Web.Round(f.Num("discount"));
            List<PlanItem> plan;
            try { plan = JsonSerializer.Deserialize<List<PlanItem>>(f.R("plan") is { Length: > 0 } p ? p : "[]") ?? []; }
            catch { throw Fail.With("c.error"); }

            var priceRow = await db.Row("select price, equivalence_prep, equivalence_primary from program_prices where program_id = @programId and intake_id = @intakeId", new { programId, intakeId })
                ?? throw Fail.With("e.no_price");
            var gross = priceRow["price"]!.GetValue<decimal>();
            // certificate-equivalence fee is added by the server on top of the price, by the student's certificate type
            var cert = await db.Scalar<string>("select cert_type from students where id = @studentId", new { studentId });
            var equiv = cert switch
            {
                "preparatory" => priceRow["equivalence_prep"]!.GetValue<decimal>(),
                "primary" => priceRow["equivalence_primary"]!.GetValue<decimal>(),
                _ => 0m,
            };
            var net = Web.Round(gross - discount);
            if (discount < 0 || net < 0) throw Fail.With("c.error");
            var sum = Web.Round(plan.Sum(x => x.amount));
            if (Math.Abs(sum - net) > 0.01m || (net > 0 && plan.Count == 0)) throw Fail.With("e.sum_mismatch");

            var enId = await db.Tx(async tx =>
            {
                Guid id;
                try
                {
                    id = await db.Scalar<Guid>("""
                        insert into enrollments (student_id, program_id, intake_id, price, discount, notes, created_by)
                        values (@studentId, @programId, @intakeId, @gross, @discount, @notes, @u) returning id
                        """, new { studentId, programId, intakeId, gross, discount, notes = f.S("notes"), u = s.UserId }, tx);
                }
                catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("e.already"); }
                for (var i = 0; i < plan.Count; i++)
                {
                    var p = plan[i];
                    await db.Exec("""
                        insert into installments (student_id, enrollment_id, kind, seq, name_ar, name_en, amount, due_date, refundable)
                        values (@studentId, @id, 'program', @seq, @na, @ne, @amount, @due::date, @refundable)
                        """, new
                    {
                        studentId, id, seq = i + 1,
                        refundable = Refund.Contains(p.refundable) ? p.refundable : "refundable",
                        na = string.IsNullOrWhiteSpace(p.name_ar) ? $"القسط {i + 1}" : p.name_ar,
                        ne = string.IsNullOrWhiteSpace(p.name_en) ? $"Installment {i + 1}" : p.name_en,
                        amount = Web.Round(p.amount),
                        due = string.IsNullOrWhiteSpace(p.due_date) ? null : p.due_date,
                    }, tx);
                }
                if (equiv > 0)
                    await db.Exec("""
                        insert into installments (student_id, enrollment_id, kind, seq, name_ar, name_en, amount, due_date, refundable)
                        values (@studentId, @id, 'other', @seq, @na, @ne, @amount, current_date, 'non_after_file')
                        """, new
                    {
                        studentId, id, seq = plan.Count + 1, amount = Web.Round(equiv),
                        na = cert == "primary" ? "مصاريف معادلة ابتدائي" : "مصاريف معادلة إعدادي",
                        ne = cert == "primary" ? "Primary certificate equivalence" : "Preparatory certificate equivalence",
                    }, tx);
                return id;
            });
            var st = await db.Row("select full_name_ar, code from students where id = @studentId", new { studentId });
            var pr = await db.Row("select name_ar, name_en from programs where id = @programId", new { programId });
            await notify.Log(s, "enrollment.created", "enrollment", enId.ToString(), studentId, new { net }, $"تسجيل في {pr?["name_ar"]}");
            await notify.Perm("finance.view", Notifier.N("n.enrolled", $"{st?["full_name_ar"]} ← {pr?["name_ar"]}", $"{st?["full_name_ar"]} → {pr?["name_en"]}",
                $"/dashboard/students/{studentId}?tab=finance"), s.UserId);
            return null;
        }, "e.enrolled"));

        g.MapPost("/enrollment-status", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("enrollments.manage");
            var id = f.Id("id");
            var status = f.T("status");
            if (status is not ("active" or "completed" or "cancelled")) throw Fail.With("c.error");
            var studentId = await db.Scalar<Guid?>("select student_id from enrollments where id = @id", new { id });
            if (status == "cancelled") await db.Exec("delete from installments where enrollment_id = @id and paid_amount = 0", new { id });
            await db.Exec("update enrollments set status = @status where id = @id", new { status, id });
            await notify.Log(s, $"enrollment.{status}", "enrollment", id.ToString(), studentId, summary: $"حالة البرنامج: {status}");
            return null;
        }));

        // ------------------------------------------------------------ installments
        g.MapPost("/installment-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("installments.manage");
            var id = f.OptId("id");
            var amount = Web.Round(f.Num("amount"));
            var nameAr = f.T("name_ar");
            var nameEn = f.T("name_en");
            var due = f.S("due_date");
            if (nameAr == "" || amount < 0) throw Fail.With("c.required");
            Guid studentId;
            if (id is not null)
            {
                var cur = await db.Row("select paid_amount, student_id from installments where id = @id", new { id }) ?? throw Fail.With("c.error");
                if (amount < cur["paid_amount"]!.GetValue<decimal>()) throw Fail.With("f.cannot_edit_paid");
                studentId = Guid.Parse(cur["student_id"]!.GetValue<string>());
                await db.Exec("update installments set name_ar = @nameAr, name_en = @nameEn, amount = @amount, due_date = @due::date where id = @id",
                    new { nameAr, nameEn, amount, due, id });
            }
            else
            {
                studentId = f.Id("student_id");
                var enrollmentId = f.OptId("enrollment_id");
                var seq = 1;
                if (enrollmentId is not null)
                    seq = (await db.Scalar<int?>("select max(seq) from installments where enrollment_id = @enrollmentId", new { enrollmentId }) ?? 0) + 1;
                await db.Exec("""
                    insert into installments (student_id, enrollment_id, kind, seq, name_ar, name_en, amount, due_date)
                    values (@studentId, @enrollmentId, @kind, @seq, @nameAr, @nameEn, @amount, @due::date)
                    """, new { studentId, enrollmentId, kind = enrollmentId is null ? "other" : "program", seq, nameAr, nameEn, amount, due });
            }
            await notify.Log(s, id is null ? "installment.created" : "installment.updated", "installment", id?.ToString(), studentId,
                summary: $"{(id is null ? "إضافة" : "تعديل")} بند: {nameAr}");
            return null;
        }));

        g.MapPost("/installment-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("installments.manage");
            var id = f.Id("id");
            var cur = await db.Row("select paid_amount, student_id, name_ar from installments where id = @id", new { id }) ?? throw Fail.With("c.error");
            if (cur["paid_amount"]!.GetValue<decimal>() > 0) throw Fail.With("f.cannot_edit_paid");
            await db.Exec("delete from installments where id = @id", new { id });
            await notify.Log(s, "installment.deleted", "installment", id.ToString(), Guid.Parse(cur["student_id"]!.GetValue<string>()), summary: $"حذف بند: {cur["name_ar"]}");
            return null;
        }));

        // ------------------------------------------------------------ payment orders
        g.MapPost("/order-create", (HttpContext ctx, Db db, Notifier notify, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("orders.create");
            var studentId = f.Id("student_id");
            var payAll = f.On("pay_all");
            var ids = f.All("installment_ids").Select(x => Guid.TryParse(x, out var g) ? g : Guid.Empty).Where(x => x != Guid.Empty).ToArray();
            if (!payAll && ids.Length == 0) throw Fail.With("f.select_items");
            var items = await db.Rows($"""
                select id, amount, paid_amount from installments
                where student_id = @studentId and paid_amount < amount {(payAll ? "" : "and id = any(@ids)")}
                """, new { studentId, ids });
            var open = items.Select(i => (id: Guid.Parse(i!["id"]!.GetValue<string>()), rem: i["amount"]!.GetValue<decimal>() - i["paid_amount"]!.GetValue<decimal>())).ToList();
            var remaining = Web.Round(open.Sum(x => x.rem));
            if (remaining <= 0) throw Fail.With("f.no_dues");
            var custom = Web.Round(f.Num("amount"));
            var amount = custom > 0 ? custom : remaining;
            if (amount > remaining + 0.001m) throw Fail.With("f.amount_exceeds");

            var order = await db.Row("""
                insert into payment_orders (student_id, amount, installment_ids, notes, created_by)
                values (@studentId, @amount, @ids, @notes, @u) returning id, number
                """, new { studentId, amount, ids = open.Select(x => x.id).ToArray(), notes = f.S("notes"), u = s.UserId });
            var orderId = order!["id"]!.GetValue<string>();
            var number = order["number"]!.GetValue<long>();
            var stu = await db.Row("select full_name_ar, code, email, user_id from students where id = @studentId", new { studentId });
            await notify.Log(s, "order.created", "order", orderId, studentId, new { amount }, $"إذن دفع #{number}");
            var body = $"#{number} — {stu!["full_name_ar"]} ({stu["code"]}) — {Mailer.Fmt(amount)}";
            await notify.Perm("payments.confirm", Notifier.N("n.new_order", body, link: "/dashboard/orders?status=pending"), s.UserId);
            await notify.User(stu["user_id"] is null ? null : Guid.Parse(stu["user_id"]!.GetValue<string>()), Notifier.N("n.new_order", body, link: "/portal"));

            if (await settings.Finance("student_email_on_order", true) && stu["email"]?.GetValue<string>() is { Length: > 0 } email)
            {
                var nameAr = await settings.NameAr();
                mail.Queue(email, $"إذن دفع رقم {number} | {nameAr}", $"إذن دفع رقم {number}",
                    $"""
                    <p>عزيزي/عزيزتي {Mailer.Esc(stu["full_name_ar"]?.GetValue<string>())}، تم إصدار إذن دفع بمبلغ <b>{Mailer.Fmt(amount)} {Mailer.Esc(await settings.Site("currency_ar", "ج.م"))}</b>.</p>
                    <p>برجاء التوجه لخزينة المركز للسداد وذكر رقم الإذن أو كود الطالب <b>{Mailer.Esc(stu["code"]?.GetValue<string>())}</b>.</p>
                    <p style="color:#6b7280;font-size:13px">A payment order of {Mailer.Fmt(amount)} {Mailer.Esc(await settings.Site("currency_en", "EGP"))} has been issued. Please pay at the center's cashier.</p>
                    """, ("بوابة الطالب / Student portal", $"{mail.SiteUrl}/portal"));
            }
            return orderId;
        }, "f.order_created"));

        g.MapPost("/order-cancel", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("orders.cancel");
            var id = f.Id("id");
            var o = await db.Row("""
                update payment_orders set status = 'cancelled', cancelled_by = @u, cancelled_at = now(), cancel_reason = @reason
                where id = @id and status = 'pending' returning student_id, number, created_by
                """, new { u = s.UserId, reason = f.S("reason"), id }) ?? throw Fail.With("c.error");
            var number = o["number"]!.GetValue<long>();
            await notify.Log(s, "order.cancelled", "order", id.ToString(), Guid.Parse(o["student_id"]!.GetValue<string>()), summary: $"إلغاء إذن دفع #{number}");
            if (o["created_by"]?.GetValue<string>() is { } cb && Guid.Parse(cb) != s.UserId)
                await notify.User(Guid.Parse(cb), Notifier.N("n.order_cancelled", $"#{number}", link: "/dashboard/orders"));
            return null;
        }));

        async Task AfterPayment(Db db, Notifier notify, Mailer mail, SettingsStore settings, Session s, Guid paymentId, Guid? orderCreator)
        {
            var pay = await db.Row("""
                select p.*, s.full_name_ar, s.code, s.email, s.user_id
                from payments p join students s on s.id = p.student_id where p.id = @paymentId
                """, new { paymentId });
            var amount = pay!["amount"]!.GetValue<decimal>();
            var receipt = pay["receipt_no"]!.GetValue<long>();
            var studentId = Guid.Parse(pay["student_id"]!.GetValue<string>());
            var body = $"{pay["full_name_ar"]} ({pay["code"]}) — {Mailer.Fmt(amount)} — #{receipt}";
            await notify.Log(s, "payment.received", "payment", paymentId.ToString(), studentId, new { amount }, $"سداد إيصال #{receipt}");
            var note = Notifier.N("n.paid", body, link: $"/dashboard/payments/{paymentId}");
            await notify.Perm(null, note, s.UserId);
            if (orderCreator is not null && orderCreator != s.UserId)
            {
                var role = await db.Scalar<string>("select role from profiles where id = @orderCreator", new { orderCreator });
                if (role != "admin") await notify.User(orderCreator, note);
            }
            await notify.User(pay["user_id"] is null ? null : Guid.Parse(pay["user_id"]!.GetValue<string>()), Notifier.N("n.paid", body, link: "/portal"));
            if (await settings.Finance("student_email_on_payment", true) && pay["email"]?.GetValue<string>() is { Length: > 0 } email)
                mail.Queue(email, $"إيصال سداد رقم {receipt} | {await settings.NameAr()}", $"تم استلام {Mailer.Fmt(amount)} {await settings.Site("currency_ar", "ج.م")}",
                    $"""
                    <p>عزيزي/عزيزتي {Mailer.Esc(pay["full_name_ar"]?.GetValue<string>())}، تم تسجيل سدادك بنجاح. رقم الإيصال <b>#{receipt}</b>.</p>
                    <p style="color:#6b7280;font-size:13px">We received your payment of {Mailer.Fmt(amount)} {Mailer.Esc(await settings.Site("currency_en", "EGP"))}. Receipt #{receipt}.</p>
                    """, ("بوابة الطالب / Student portal", $"{mail.SiteUrl}/portal"));
        }

        string Method(Form f) => Methods.Contains(f.T("method")) ? f.T("method") : "cash";

        g.MapPost("/order-confirm", (HttpContext ctx, Db db, Notifier notify, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("payments.confirm");
            var id = f.Id("order_id");
            var order = await db.Row("select * from payment_orders where id = @id", new { id });
            if (order is null || order["status"]!.GetValue<string>() != "pending") throw Fail.With("c.error");
            var ids = (order["installment_ids"] as JsonArray)?.Select(x => Guid.Parse(x!.GetValue<string>())).ToArray() ?? [];
            var paymentId = await db.Scalar<Guid>("select apply_payment(@student::uuid, @amount::numeric, @ids::uuid[], @method::text, @reference::text, @notes::text, @actor::uuid, @order::uuid)", new
            {
                student = Guid.Parse(order["student_id"]!.GetValue<string>()),
                amount = order["amount"]!.GetValue<decimal>(),
                ids = ids.Length > 0 ? ids : null,
                method = Method(f),
                reference = f.S("reference"),
                notes = f.S("notes"),
                actor = s.UserId,
                order = id,
            });
            await AfterPayment(db, notify, mail, settings, s, paymentId, order["created_by"] is null ? null : Guid.Parse(order["created_by"]!.GetValue<string>()));
            return paymentId;
        }, "f.payment_done"));

        g.MapPost("/payment-record", (HttpContext ctx, Db db, Notifier notify, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("payments.confirm");
            var amount = Web.Round(f.Num("amount"));
            if (amount <= 0) throw Fail.With("c.required");
            var ids = f.All("installment_ids").Select(Guid.Parse).ToArray();
            var paymentId = await db.Scalar<Guid>("select apply_payment(@student::uuid, @amount::numeric, @ids::uuid[], @method::text, @reference::text, @notes::text, @actor::uuid, null::uuid)", new
            {
                student = f.Id("student_id"),
                amount,
                ids = ids.Length > 0 ? ids : null,
                method = Method(f),
                reference = f.S("reference"),
                notes = f.S("notes"),
                actor = s.UserId,
            });
            await AfterPayment(db, notify, mail, settings, s, paymentId, null);
            return paymentId;
        }, "f.payment_done"));

        g.MapPost("/payment-void", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("payments.void");
            var id = f.Id("id");
            var reason = f.S("reason");
            await db.Exec("select void_payment(@id::uuid, @u::uuid, @reason::text)", new { id, u = s.UserId, reason });
            var p = await db.Row("select student_id, receipt_no from payments where id = @id", new { id });
            await notify.Log(s, "payment.voided", "payment", id.ToString(), Guid.Parse(p!["student_id"]!.GetValue<string>()), new { reason }, $"إلغاء إيصال #{p["receipt_no"]}");
            var b = $"#{p["receipt_no"]} — {reason}";
            await notify.Perm(null, Notifier.N("n.voided", b, link: $"/dashboard/payments/{id}"), s.UserId);
            return null;
        }));
    }
}
