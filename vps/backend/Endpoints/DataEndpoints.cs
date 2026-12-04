using System.Text.Json.Nodes;
using Elshorouk.Api.Core;

namespace Elshorouk.Api.Endpoints;

/// <summary>Read endpoints for the dashboard / portal pages. Response keys match the variables the pages use.</summary>
public static class DataEndpoints
{
    const string IntakeJson = """
        (select json_build_object('name_ar', i.name_ar, 'name_en', i.name_en, 'academic_years', json_build_object('name', y.name))
         from intakes i left join academic_years y on y.id = i.academic_year_id where i.id = {0}) as intakes
        """;

    static string IntakeOf(string col) => string.Format(IntakeJson, col);

    const string ZeroBalance = "json_build_object('total_due', 0, 'total_paid', 0, 'remaining', 0, 'overdue', 0)";

    static string? Q(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    static Guid? G(string? s) => Guid.TryParse(s, out var g) ? g : null;

    public static Task<JsonObject> Options(Db db) => Task.Run(async () => new JsonObject
    {
        ["programs"] = await db.Rows("select id, name_ar, name_en from programs order by sort_order"),
        ["years"] = await db.Rows("select id, name, is_current from academic_years order by start_date desc nulls last"),
        ["intakes"] = await db.Rows("""
            select i.id, i.name_ar, i.name_en, i.seq, i.academic_year_id, i.profile_fee, i.is_open, json_build_object('name', y.name) as academic_years
            from intakes i left join academic_years y on y.id = i.academic_year_id order by i.seq
            """),
        ["fields"] = await db.Rows("select * from custom_fields where active order by sort_order"),
    });

    static async Task<JsonArray> People(Db db, IEnumerable<string?> ids)
    {
        var list = ids.Where(x => x is not null).Select(x => Guid.Parse(x!)).Distinct().ToArray();
        return list.Length == 0 ? [] : await db.Rows("select id, full_name from profiles where id = any(@list)", new { list });
    }

    static IEnumerable<string?> Col(JsonArray rows, params string[] keys) =>
        rows.SelectMany(r => keys.Select(k => r![k]?.GetValue<string>()));

    // ------------------------------------------------------------------ students search
    public sealed record StudentFilters(string? q, string? program, string? intake, string? year, string? status, string? inst, string? inst_state, string? pay, string? page);

    public static async Task<(JsonArray students, long total, int page)> SearchStudents(Db db, StudentFilters f, int limit, bool finance, int? pageOverride = null)
    {
        var page = pageOverride ?? Web.Page(f.page);
        var q = Q(f.q);
        var rows = await db.Rows("""
            select * from search_students(@q, @program, @intake, @year, @status, @inst, @inst_state, @pay, @limit, @offset)
            """, new
        {
            q = q is null ? null : Web.Like(q.Length > 100 ? q[..100] : q),
            program = G(f.program), intake = G(f.intake), year = G(f.year), status = Q(f.status),
            // finance filters are only honoured for users with finance access
            inst = finance && int.TryParse(f.inst, out var n) ? n : (int?)null,
            inst_state = finance ? Q(f.inst_state) : null,
            pay = finance ? Q(f.pay) : null,
            limit, offset = (page - 1) * limit,
        });
        var total = rows.Count > 0 ? rows[0]!["total"]!.GetValue<long>() : 0;
        if (rows.Count == 0) return ([], total, page);
        var ids = rows.Select(r => Guid.Parse(r!["id"]!.GetValue<string>())).ToArray();
        var students = await db.Rows($"""
            select s.*, {IntakeOf("s.intake_id")},
              {(finance ? $"coalesce((select row_to_json(b) from student_balances b where b.student_id = s.id), {ZeroBalance})" : ZeroBalance)} as balance,
              coalesce((select json_agg(json_build_object('name_ar', p.name_ar, 'name_en', p.name_en))
                        from enrollments e join programs p on p.id = e.program_id
                        where e.student_id = s.id and e.status <> 'cancelled'), '[]') as programs
            from unnest(@ids) with ordinality u(id, ord) join students s on s.id = u.id
            order by u.ord
            """, new { ids });
        return (students, total, page);
    }

    // ------------------------------------------------------------------ dues
    public sealed record DuesFilters(string? program, string? intake, string? seq, string? status, string? overdue, string? from, string? to, string? kind, string? q, string? page);

    const string DuesFrom = """
        from installments i
        join students s on s.id = i.student_id
        left join enrollments e on e.id = i.enrollment_id
        where (e.id is null or e.status <> 'cancelled')
          and (@program::uuid is null or e.program_id = @program::uuid)
          and (@intake::uuid is null or e.intake_id = @intake::uuid)
          and (@seq::int is null or (i.seq = @seq::int and i.kind = 'program'))
          and (@kind::text is null or i.kind = @kind::text)
          and (@status::text is null or (@status::text = 'open' and i.status <> 'paid') or i.status = @status::text)
          and (not @overdue or (i.status <> 'paid' and i.due_date < current_date))
          and (@from::date is null or i.due_date >= @from::date)
          and (@to::date is null or i.due_date <= @to::date)
          and (@q::text is null or s.full_name_ar ilike @q or s.full_name_en ilike @q or s.code ilike @q or s.national_id ilike @q or s.phone ilike @q)
        """;

    const string DuesSelect = """
        select i.*,
          json_build_object('id', s.id, 'full_name_ar', s.full_name_ar, 'full_name_en', s.full_name_en, 'code', s.code, 'phone', s.phone, 'guardian_phone', s.guardian_phone) as students,
          case when e.id is null then null else json_build_object('program_id', e.program_id, 'intake_id', e.intake_id, 'status', e.status,
            'programs', (select json_build_object('name_ar', p.name_ar, 'name_en', p.name_en) from programs p where p.id = e.program_id),
            'intakes', (select json_build_object('name_ar', it.name_ar, 'name_en', it.name_en) from intakes it where it.id = e.intake_id)) end as enrollments
        """;

    static object DuesParams(DuesFilters f)
    {
        var q = Q(f.q);
        return new
        {
            program = G(f.program)?.ToString(), intake = G(f.intake)?.ToString(),
            seq = int.TryParse(f.seq, out var n) ? n.ToString() : null,
            kind = Q(f.kind), status = Q(f.status), overdue = !string.IsNullOrEmpty(f.overdue),
            from = DateOnly.TryParse(f.from, out var a) ? a.ToString("yyyy-MM-dd") : null,
            to = DateOnly.TryParse(f.to, out var b) ? b.ToString("yyyy-MM-dd") : null,
            q = q is null ? null : "%" + Web.Like(q.Length > 100 ? q[..100] : q) + "%",
        };
    }

    public static Task<JsonArray> DuesAll(Db db, DuesFilters f) =>
        db.Rows($"{DuesSelect} {DuesFrom} order by i.due_date asc nulls last, i.id limit 100000", DuesParams(f));

    // ------------------------------------------------------------------ routes
    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/data");

        g.MapGet("/layout", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
        {
            s.Need();
            return new
            {
                orders = s.Has("payments.confirm") || s.Has("finance.view") ? await db.Count("select count(*) from payment_orders where status = 'pending'") : 0,
                apps = s.Has("applications.manage") ? await db.Count("select count(*) from applications where status = 'new'") : 0,
            };
        }));

        g.MapGet("/overview", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
        {
            s.Need();
            var stats = (await db.Json("select dashboard_stats()"))!.AsObject();
            if (!s.Has("finance.view") && !s.Has("payments.confirm"))
                foreach (var k in new[] { "total_due", "remaining", "overdue", "collected", "today", "pending_amount" }) stats.Remove(k);
            return new
            {
                stats,
                activity = s.Has("students.view")
                    ? await db.Rows("select id, full_name_ar, full_name_en, code, last_activity, last_activity_at from students order by last_activity_at desc limit 10")
                    : [],
            };
        }));

        g.MapGet("/activity", (HttpContext ctx, Db db, string? page) => Web.Data(ctx, async s =>
        {
            var p = Web.Page(page);
            return new
            {
                data = await db.Rows("""
                    select a.*, case when st.id is null then null else json_build_object('id', st.id, 'full_name_ar', st.full_name_ar, 'code', st.code) end as students
                    from activity_log a left join students st on st.id = a.student_id
                    order by a.created_at desc limit 50 offset @off
                    """, new { off = (p - 1) * 50 }),
                count = await db.Count("select count(*) from activity_log"),
            };
        }, "activity.view"));

        g.MapGet("/applications", (HttpContext ctx, Db db, string? status) => Web.Data(ctx, async s => await db.Rows("""
            select a.*, (select json_build_object('name_ar', p.name_ar, 'name_en', p.name_en) from programs p where p.id = a.program_id) as programs
            from applications a where (@status::text = 'all' or a.status = @status::text)
            order by a.created_at desc limit 300
            """, new { status = status ?? "new" }), "applications.manage"));

        g.MapGet("/applications/{id:guid}", (HttpContext ctx, Db db, Guid id) => Web.Data(ctx, async s =>
            await db.Row("select * from applications where id = @id", new { id }), "students.create"));

        g.MapGet("/fields", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
            await db.Rows("select * from custom_fields order by sort_order, created_at"), "fields.manage"));

        g.MapGet("/options", (HttpContext ctx, Db db) => Web.Data(ctx, async s => { s.Need(); return await Options(db); }));

        g.MapGet("/students", (HttpContext ctx, Db db, [AsParameters] StudentFilters f, string? all) => Web.Data(ctx, async s =>
        {
            var fin = s.Has("finance.view");
            if (all != "1")
            {
                var (students, total, page) = await SearchStudents(db, f, 25, fin);
                return new { students, total, page };
            }
            // export: every match, in 1000-row batches
            var outRows = new JsonArray();
            for (var p = 1; p <= 200; p++)
            {
                var (rows, total, _) = await SearchStudents(db, f, 1000, fin, p);
                foreach (var r in rows) outRows.Add(r!.DeepClone());
                if (outRows.Count >= total || rows.Count == 0) break;
            }
            return new { students = outRows, total = outRows.Count, page = 1 };
        }, "students.view"));

        g.MapGet("/students/{id:guid}", (HttpContext ctx, Db db, FileStore files, Guid id) => Web.Data(ctx, async s =>
        {
            var fin = s.Has("finance.view") || s.Has("payments.confirm");
            var canOrders = fin || s.Has("orders.create");
            var st = await db.Row($"select s.*, {IntakeOf("s.intake_id")} from students s where s.id = @id", new { id }) ?? throw Fail.With(Fail.NotFound);
            var opts = await Options(db);
            var orders = canOrders ? await db.Rows("select * from payment_orders where student_id = @id order by created_at desc", new { id }) : [];
            var payments = fin ? await db.Rows("select * from payments where student_id = @id order by received_at desc", new { id }) : [];
            return new
            {
                st,
                bal = fin ? await db.Row("select * from student_balances where student_id = @id", new { id }) : null,
                enrollments = await db.Rows($"""
                    select e.*, (select json_build_object('name_ar', p.name_ar, 'name_en', p.name_en) from programs p where p.id = e.program_id) as programs,
                      {IntakeOf("e.intake_id")}
                    from enrollments e where e.student_id = @id order by e.created_at
                    """, new { id }),
                inst = canOrders ? await db.Rows("select * from installments where student_id = @id order by kind desc, due_date nulls last, seq", new { id }) : [],
                orders,
                payments,
                activity = s.Has("activity.view") ? await db.Rows("select * from activity_log where student_id = @id order by created_at desc limit 100", new { id }) : [],
                opts,
                prices = await db.Rows("select * from program_prices"),
                docs = s.Has("students.documents") ? files.DocUrls(st, opts["fields"]!.AsArray()) : new JsonObject(),
                people = await People(db, Col(orders, "created_by", "confirmed_by").Concat(Col(payments, "received_by"))),
            };
        }, "students.view"));

        g.MapGet("/students/{id:guid}/edit", (HttpContext ctx, Db db, FileStore files, Guid id) => Web.Data(ctx, async s =>
        {
            var student = await db.Row("select * from students where id = @id", new { id }) ?? throw Fail.With(Fail.NotFound);
            var opts = await Options(db);
            return new { student, opts, previews = s.Has("students.documents") ? files.DocUrls(student, opts["fields"]!.AsArray()) : new JsonObject() };
        }, "students.edit"));

        g.MapGet("/students/{id:guid}/print", (HttpContext ctx, Db db, FileStore files, Guid id) => Web.Data(ctx, async s =>
        {
            var st = await db.Row($"select s.*, {IntakeOf("s.intake_id")} from students s where s.id = @id", new { id }) ?? throw Fail.With(Fail.NotFound);
            var fin = s.Has("finance.view");
            return new
            {
                st,
                bal = fin ? await db.Row("select * from student_balances where student_id = @id", new { id }) : null,
                en = await db.Rows("""
                    select e.*, (select json_build_object('name_ar', p.name_ar, 'name_en', p.name_en) from programs p where p.id = e.program_id) as programs
                    from enrollments e where e.student_id = @id and e.status <> 'cancelled'
                    """, new { id }),
                inst = fin ? await db.Rows("select * from installments where student_id = @id order by kind desc, due_date, seq", new { id }) : [],
                opts = await Options(db),
                docs = s.Has("students.documents") ? files.DocUrls(st, null) : new JsonObject(),
            };
        }, "students.view"));

        g.MapGet("/dues", (HttpContext ctx, Db db, [AsParameters] DuesFilters f, string? all) => Web.Data(ctx, async s =>
        {
            if (all == "1") return new { rows = await DuesAll(db, f) };
            var page = Web.Page(f.page);
            var p = DuesParams(f);
            var rows = await db.Rows($"{DuesSelect} {DuesFrom} order by i.due_date asc nulls last, i.id limit 50 offset {(page - 1) * 50}", p);
            var t = await db.Row($"select count(*) as count, coalesce(sum(i.amount), 0) as amount, coalesce(sum(i.paid_amount), 0) as paid {DuesFrom}", p);
            return new
            {
                rows,
                totals = new { amount = t!["amount"], paid = t["paid"] },
                count = t["count"],
                page,
                size = 50,
            };
        }, "finance.view"));

        g.MapGet("/orders", (HttpContext ctx, Db db, string? status, string? q, string? page) => Web.Data(ctx, async s =>
        {
            s.NeedAny("finance.view", "payments.confirm", "orders.create");
            var p = Web.Page(page);
            var term = Q(q);
            var prm = new
            {
                status = (status ?? "pending") == "all" ? null : status ?? "pending",
                num = term is not null && long.TryParse(term, out var n) ? n.ToString() : null,
                q = term is not null && !long.TryParse(term, out _) ? "%" + Web.Like(term) + "%" : null,
            };
            const string where = """
                from payment_orders o join students s on s.id = o.student_id
                where (@status::text is null or o.status = @status::text)
                  and (@num::bigint is null or o.number = @num::bigint)
                  and (@q::text is null or s.full_name_ar ilike @q or s.code ilike @q)
                """;
            var orders = await db.Rows($"""
                select o.*, json_build_object('id', s.id, 'full_name_ar', s.full_name_ar, 'full_name_en', s.full_name_en, 'code', s.code, 'phone', s.phone) as students
                {where} order by o.created_at desc limit 30 offset {(p - 1) * 30}
                """, prm);
            return new { orders, count = await db.Count($"select count(*) {where}", prm), people = await People(db, Col(orders, "created_by", "confirmed_by")) };
        }));

        g.MapGet("/payments", (HttpContext ctx, Db db, string? from, string? to, string? method, string? q, string? page) => Web.Data(ctx, async s =>
        {
            s.NeedAny("finance.view", "payments.confirm");
            var p = Web.Page(page);
            var term = Q(q);
            var prm = new
            {
                from = DateOnly.TryParse(from, out var a) ? a.ToString("yyyy-MM-dd") : null,
                to = DateOnly.TryParse(to, out var b) ? b.ToString("yyyy-MM-dd") : null,
                method = Q(method),
                num = term is not null && long.TryParse(term, out var n) ? n.ToString() : null,
                q = term is not null && !long.TryParse(term, out _) ? "%" + Web.Like(term) + "%" : null,
            };
            const string where = """
                from payments x join students s on s.id = x.student_id
                where (@from::date is null or x.received_at >= @from::date)
                  and (@to::date is null or x.received_at < @to::date + 1)
                  and (@method::text is null or x.method = @method::text)
                  and (@num::bigint is null or x.receipt_no = @num::bigint)
                  and (@q::text is null or s.full_name_ar ilike @q or s.code ilike @q)
                """;
            var data = await db.Rows($"""
                select x.*, json_build_object('id', s.id, 'full_name_ar', s.full_name_ar, 'full_name_en', s.full_name_en, 'code', s.code) as students
                {where} order by x.received_at desc limit 30 offset {(p - 1) * 30}
                """, prm);
            return new { data, count = await db.Count($"select count(*) {where}", prm), people = await People(db, Col(data, "received_by")) };
        }));

        g.MapGet("/payments/{id:guid}", (HttpContext ctx, Db db, Guid id) => Web.Data(ctx, async s =>
        {
            s.NeedAny("finance.view", "payments.confirm");
            var p = await db.Row("""
                select x.*, json_build_object('id', s.id, 'full_name_ar', s.full_name_ar, 'full_name_en', s.full_name_en, 'code', s.code,
                  'national_id', s.national_id, 'phone', s.phone) as students
                from payments x join students s on s.id = x.student_id where x.id = @id
                """, new { id }) ?? throw Fail.With(Fail.NotFound);
            var instIds = (p["allocations"] as JsonArray ?? []).Select(a => Guid.Parse(a!["installment_id"]!.GetValue<string>())).ToArray();
            return new
            {
                p,
                inst = instIds.Length == 0 ? [] : await db.Rows("""
                    select i.id, i.name_ar, i.name_en,
                      (select json_build_object('programs', json_build_object('name_ar', pr.name_ar, 'name_en', pr.name_en))
                       from enrollments e join programs pr on pr.id = e.program_id where e.id = i.enrollment_id) as enrollments
                    from installments i where i.id = any(@instIds)
                    """, new { instIds }),
                rec = p["received_by"] is null ? null : await db.Row("select full_name from profiles where id = @u", new { u = Guid.Parse(p["received_by"]!.GetValue<string>()) }),
                bal = await db.Row("select * from student_balances where student_id = @sid", new { sid = Guid.Parse(p["student_id"]!.GetValue<string>()) }),
                order = p["order_id"] is null ? null : await db.Row("select number from payment_orders where id = @o", new { o = Guid.Parse(p["order_id"]!.GetValue<string>()) }),
            };
        }));

        g.MapGet("/programs", (HttpContext ctx, Db db) => Web.Data(ctx, async s => new
        {
            programs = await db.Rows("select * from programs order by sort_order, created_at"),
            counts = await db.Rows("select program_id, count(*) as n from enrollments where status <> 'cancelled' group by program_id"),
        }, "programs.manage"));

        g.MapGet("/programs/{id:guid}", (HttpContext ctx, Db db, Guid id) => Web.Data(ctx, async s => new
        {
            program = await db.Row("select * from programs where id = @id", new { id }) ?? throw Fail.With(Fail.NotFound),
            years = await YearsWithIntakes(db),
            prices = await db.Rows("select * from program_prices where program_id = @id", new { id }),
        }, "programs.manage"));

        g.MapGet("/years", (HttpContext ctx, Db db) => Web.Data(ctx, async s => await YearsWithIntakes(db), "years.manage"));

        g.MapGet("/users", (HttpContext ctx, Db db, string? tab, string? q, string? page) => Web.Data(ctx, async s =>
        {
            var crs = await db.Rows("select * from custom_roles order by created_at");
            var p = Web.Page(page);
            JsonArray users = [], roleCounts = [];
            long count = 0;
            if (tab == "roles" && s.IsAdmin)
                roleCounts = await db.Rows("select role_id, count(*) as n from profiles where role_id is not null group by role_id");
            else if (tab != "permissions" && tab != "roles")
            {
                var term = Q(q);
                var prm = new { students = tab == "students", q = term is null ? null : "%" + Web.Like(term) + "%" };
                const string where = """
                    from profiles where (case when @students then role = 'student' else role <> 'student' end)
                      and (@q::text is null or full_name ilike @q or email ilike @q or phone ilike @q)
                    """;
                users = await db.Rows($"select * {where} order by created_at desc limit 30 offset {(p - 1) * 30}", prm);
                count = await db.Count($"select count(*) {where}", prm);
            }
            return new { crs, users, count, roleCounts };
        }, "users.manage"));

        g.MapGet("/pages", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
            await db.Rows("select * from pages order by sort_order"), "settings.manage"));

        g.MapGet("/portal", (HttpContext ctx, Db db, FileStore files) => Web.Data(ctx, async s =>
        {
            var st = await db.Row($"select s.*, {IntakeOf("s.intake_id")} from students s where s.user_id = @u", new { u = s.UserId });
            var notes = await db.Rows("select * from notifications where user_id = @u order by created_at desc limit 20", new { u = s.UserId });
            if (st is null) return new { st, notes };
            var id = Guid.Parse(st["id"]!.GetValue<string>());
            return (object)new
            {
                st,
                notes,
                bal = await db.Row("select * from student_balances where student_id = @id", new { id }),
                en = await db.Rows("""
                    select e.*, (select json_build_object('name_ar', p.name_ar, 'name_en', p.name_en) from programs p where p.id = e.program_id) as programs,
                      (select json_build_object('name_ar', i.name_ar, 'name_en', i.name_en) from intakes i where i.id = e.intake_id) as intakes
                    from enrollments e where e.student_id = @id and e.status <> 'cancelled'
                    """, new { id }),
                inst = await db.Rows("select * from installments where student_id = @id order by kind desc, due_date, seq", new { id }),
                pays = await db.Rows("select * from payments where student_id = @id and not voided order by received_at desc", new { id }),
                orders = await db.Rows("select * from payment_orders where student_id = @id and status = 'pending'", new { id }),
                docs = files.DocUrls(st, null),
            };
        }));
    }

    static Task<JsonArray> YearsWithIntakes(Db db) => db.Rows("""
        select y.*, coalesce((select json_agg(i order by i.seq) from intakes i where i.academic_year_id = y.id), '[]') as intakes
        from academic_years y order by y.start_date desc nulls last
        """);
}
