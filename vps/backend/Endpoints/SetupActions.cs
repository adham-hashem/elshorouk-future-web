using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Elshorouk.Api.Core;
using Npgsql;

namespace Elshorouk.Api.Endpoints;

public static partial class SetupActions
{
    [GeneratedRegex(@"[^\p{L}\p{N}]+")] private static partial Regex NonWord();
    [GeneratedRegex(@"[^a-z0-9]+")] private static partial Regex NonKey();

    public static string Slugify(string s)
    {
        var r = NonWord().Replace(s.ToLowerInvariant().Trim(), "-").Trim('-');
        if (r.Length > 60) r = r[..60];
        return r == "" ? $"item-{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}" : r;
    }

    static readonly string[] AR = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر", "الحادي عشر", "الثاني عشر"];

    static (string ar, string en) IntakeName(int n) =>
        ($"الدفعة {(n <= AR.Length ? AR[n - 1] : n.ToString())}", $"Intake {n}");

    /// <summary>"admin" | "student_affairs" | "accountant" | "custom:&lt;uuid&gt;". Non-admins may only grant custom roles whose
    /// permissions they already hold (no escalation).</summary>
    static async Task<(string role, Guid? roleId)?> ParseRole(Db db, string? raw, Session actor)
    {
        if (raw is null) return null;
        if (raw is "admin" or "student_affairs" or "accountant") return (raw, null);
        if (raw.StartsWith("custom:") && Guid.TryParse(raw[7..], out var rid))
        {
            var perms = await db.Scalar<string[]>("select permissions from custom_roles where id = @rid", new { rid }) ?? throw Fail.With("c.error");
            if (!actor.IsAdmin && !perms.All(actor.Has)) throw Fail.With("c.not_allowed");
            return ("custom", rid);
        }
        throw Fail.With("c.required");
    }

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/actions").DisableAntiforgery();

        // ------------------------------------------------------------ programs
        g.MapPost("/program-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            var id = f.OptId("id");
            var nameAr = f.T("name_ar");
            if (nameAr == "") throw Fail.With("c.required");
            var p = new
            {
                id, name_ar = nameAr, name_en = f.T("name_en"),
                short_ar = f.R("short_ar"), short_en = f.R("short_en"),
                description_ar = f.R("description_ar"), description_en = f.R("description_en"),
                duration_ar = f.R("duration_ar"), duration_en = f.R("duration_en"),
                icon = f.S("icon") ?? "GraduationCap", image_url = f.S("image_url"),
                slug = Slugify(f.S("slug") ?? f.S("name_en") ?? nameAr),
                active = f.On("active"), show_on_site = f.On("show_on_site"), sort_order = (int)f.Num("sort_order"),
            };
            try
            {
                await db.Exec(id is not null
                    ? """
                      update programs set name_ar=@name_ar, name_en=@name_en, short_ar=@short_ar, short_en=@short_en,
                        description_ar=@description_ar, description_en=@description_en, duration_ar=@duration_ar, duration_en=@duration_en,
                        icon=@icon, image_url=@image_url, slug=@slug, active=@active, show_on_site=@show_on_site, sort_order=@sort_order
                      where id = @id
                      """
                    : """
                      insert into programs (name_ar, name_en, short_ar, short_en, description_ar, description_en, duration_ar, duration_en,
                        icon, image_url, slug, active, show_on_site, sort_order)
                      values (@name_ar, @name_en, @short_ar, @short_en, @description_ar, @description_en, @duration_ar, @duration_en,
                        @icon, @image_url, @slug, @active, @show_on_site, @sort_order)
                      """, p);
            }
            catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("slug already used / الرابط مستخدم"); }
            await notify.Log(s, id is null ? "program.created" : "program.updated", "program", id?.ToString(), details: new { name_ar = nameAr });
            return null;
        }));

        g.MapPost("/program-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            var id = f.Id("id");
            if (await db.Count("select count(*) from enrollments where program_id = @id", new { id }) > 0) throw Fail.With("p.has_students");
            await db.Exec("delete from programs where id = @id", new { id });
            await notify.Log(s, "program.deleted", "program", id.ToString());
            return null;
        }));

        g.MapPost("/price-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            var programId = f.Id("program_id");
            var intakeId = f.Id("intake_id");
            var price = Math.Max(0, f.Num("price"));
            var eqPrep = Math.Max(0, f.Num("equivalence_prep"));
            var eqPrimary = Math.Max(0, f.Num("equivalence_primary"));
            JsonNode installments;
            try { installments = JsonNode.Parse(f.R("installments") is { Length: > 0 } x ? x : "[]") as JsonArray ?? throw new(); }
            catch { throw Fail.With("c.error"); }
            await db.Exec("""
                insert into program_prices (program_id, intake_id, price, installments, equivalence_prep, equivalence_primary)
                values (@programId, @intakeId, @price, @inst::jsonb, @eqPrep, @eqPrimary)
                on conflict (program_id, intake_id) do update set price = excluded.price, installments = excluded.installments,
                  equivalence_prep = excluded.equivalence_prep, equivalence_primary = excluded.equivalence_primary
                """, new { programId, intakeId, price, inst = installments.ToJsonString(), eqPrep, eqPrimary });
            await notify.Log(s, "price.saved", "program", programId.ToString(), details: new { intake_id = intakeId, price });
            return null;
        }, "p.price_saved"));

        g.MapPost("/price-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            await db.Exec("delete from program_prices where program_id = @p and intake_id = @i", new { p = f.Id("program_id"), i = f.Id("intake_id") });
            return null;
        }));

        // ------------------------------------------------------------ academic years & intakes
        g.MapPost("/year-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("years.manage");
            var id = f.OptId("id");
            var p = new { id, name = f.T("name"), start = f.S("start_date"), end = f.S("end_date"), cur = f.On("is_current") };
            if (p.name == "") throw Fail.With("c.required");
            await db.Tx(async tx =>
            {
                if (p.cur) await db.Exec("update academic_years set is_current = false where id is distinct from @id", new { id }, tx);
                try
                {
                    if (id is not null)
                        await db.Exec("update academic_years set name=@name, start_date=@start::date, end_date=@end::date, is_current=@cur where id=@id", p, tx);
                    else
                    {
                        var yid = await db.Scalar<Guid>("insert into academic_years (name, start_date, end_date, is_current) values (@name, @start::date, @end::date, @cur) returning id", p, tx);
                        var n = (int)Math.Min(12, Math.Max(0, f.Num("intakes_count", 3)));
                        var fee = Math.Max(0, f.Num("profile_fee"));
                        for (var i = 1; i <= n; i++)
                        {
                            var (ar, en) = IntakeName(i);
                            await db.Exec("insert into intakes (academic_year_id, seq, name_ar, name_en, profile_fee) values (@yid, @i, @ar, @en, @fee)", new { yid, i, ar, en, fee }, tx);
                        }
                    }
                }
                catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("c.duplicate"); }
                return 0;
            });
            await notify.Log(s, id is null ? "year.created" : "year.updated", "year", details: new { name = p.name });
            return null;
        }));

        g.MapPost("/year-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("years.manage");
            var id = f.Id("id");
            var used = await db.Scalar<bool>("""
                select exists(select 1 from enrollments e join intakes i on i.id = e.intake_id where i.academic_year_id = @id)
                    or exists(select 1 from students st join intakes i on i.id = st.intake_id where i.academic_year_id = @id)
                """, new { id });
            if (used) throw Fail.With("y.has_students");
            await db.Exec("delete from academic_years where id = @id", new { id });
            await notify.Log(s, "year.deleted", "year", id.ToString());
            return null;
        }));

        g.MapPost("/intake-save", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("years.manage");
            var id = f.OptId("id");
            var p = new
            {
                id, name_ar = f.T("name_ar"), name_en = f.T("name_en"), start = f.S("start_date"), end = f.S("end_date"),
                fee = Math.Max(0, f.Num("profile_fee")), open = f.On("is_open"),
            };
            if (p.name_ar == "") throw Fail.With("c.required");
            if (id is not null)
                await db.Exec("update intakes set name_ar=@name_ar, name_en=@name_en, start_date=@start::date, end_date=@end::date, profile_fee=@fee, is_open=@open where id=@id", p);
            else
            {
                var year = f.Id("academic_year_id");
                await db.Exec("""
                    insert into intakes (academic_year_id, seq, name_ar, name_en, start_date, end_date, profile_fee, is_open)
                    values (@year, coalesce((select max(seq) from intakes where academic_year_id = @year), 0) + 1, @name_ar, @name_en, @start::date, @end::date, @fee, @open)
                    """, new { year, p.name_ar, p.name_en, p.start, p.end, p.fee, p.open });
            }
            return null;
        }));

        g.MapPost("/intake-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("years.manage");
            var id = f.Id("id");
            if (await db.Scalar<bool>("select exists(select 1 from enrollments where intake_id = @id) or exists(select 1 from students where intake_id = @id)", new { id }))
                throw Fail.With("y.has_students");
            await db.Exec("delete from intakes where id = @id", new { id });
            return null;
        }));

        // ------------------------------------------------------------ custom student fields
        g.MapPost("/field-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("fields.manage");
            var id = f.OptId("id");
            var label = f.T("label_ar");
            if (label == "") throw Fail.With("c.required");
            var type = f.S("type") ?? "text";
            var options = new JsonArray(f.R("options").Split('\n').Select(x => x.Trim()).Where(x => x != "").Select(x => (JsonNode)x).ToArray());
            var p = new { id, label, label_en = f.T("label_en"), type, options = options.ToJsonString(), required = f.On("required"), active = f.On("active"), show = f.On("show_in_list"), sort = (int)f.Num("sort_order") };
            if (id is not null)
                await db.Exec("update custom_fields set label_ar=@label, label_en=@label_en, type=@type, options=@options::jsonb, required=@required, active=@active, show_in_list=@show, sort_order=@sort where id=@id", p);
            else
            {
                var raw = f.S("key") ?? f.S("label_en") ?? $"field_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
                var key = NonKey().Replace(raw.ToLowerInvariant(), "_").Trim('_');
                if (key == "") key = $"field_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}";
                try
                {
                    await db.Exec("""
                        insert into custom_fields (key, label_ar, label_en, type, options, required, active, show_in_list, sort_order)
                        values (@key, @label, @label_en, @type, @options::jsonb, @required, @active, @show, @sort)
                        """, new { key, p.label, p.label_en, p.type, p.options, p.required, p.active, p.show, p.sort });
                }
                catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("fl.key_exists"); }
            }
            await notify.Log(s, id is null ? "field.created" : "field.updated", "field", details: new { label_ar = label });
            return null;
        }));

        g.MapPost("/field-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("fields.manage");
            var id = f.Id("id");
            await db.Exec("delete from custom_fields where id = @id", new { id });
            await notify.Log(s, "field.deleted", "field", id.ToString());
            return null;
        }));

        // ------------------------------------------------------------ custom roles (admin only)
        g.MapPost("/role-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            if (!s.IsAdmin) throw Fail.With("c.not_allowed");
            var id = f.OptId("id");
            var name = f.T("name_ar");
            if (name == "") throw Fail.With("c.required");
            var perms = Perms.Valid(f.All("permissions")).Distinct().ToArray();
            var p = new { id, name, name_en = f.S("name_en"), perms };
            await db.Exec(id is not null
                ? "update custom_roles set name_ar=@name, name_en=@name_en, permissions=@perms where id=@id"
                : "insert into custom_roles (name_ar, name_en, permissions) values (@name, @name_en, @perms)", p);
            await notify.Log(s, id is null ? "role.created" : "role.updated", "role", id?.ToString(), details: new { name_ar = name, permissions = perms });
            return null;
        }));

        g.MapPost("/role-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            if (!s.IsAdmin) throw Fail.With("c.not_allowed");
            var id = f.Id("id");
            if (await db.Count("select count(*) from profiles where role_id = @id", new { id }) > 0) throw Fail.With("u.role_in_use");
            await db.Exec("delete from custom_roles where id = @id", new { id });
            await notify.Log(s, "role.deleted", "role", id.ToString());
            return null;
        }));

        // ------------------------------------------------------------ users
        g.MapPost("/user-create", (HttpContext ctx, Db db, Notifier notify, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            var email = f.T("email").ToLowerInvariant();   // optional: only used to recover a forgotten password
            var phone = Phones.Normalize(f.T("phone"));   // the login name
            var name = f.T("full_name");
            var parsed = await ParseRole(db, f.S("role"), s);
            if (parsed is null || phone == "" || name == "") throw Fail.With("c.required");
            if (!Phones.Valid(phone)) throw Fail.With("u.bad_phone");
            var (role, roleId) = parsed.Value;
            if (role == "admin" && !s.IsAdmin) throw Fail.With("c.not_allowed"); // only admins can mint admins
            var password = f.R("password");
            var generated = password == "";
            if (generated && email == "") throw Fail.With("u.need_password"); // nowhere to send a generated password
            if (generated) password = Tokens.RandomPassword();
            if (password.Length < 8) throw Fail.With("a.weak");
            var uid = await db.Tx(async tx =>
            {
                var uid = await AuthEndpoints.CreateAccount(db, tx, email, phone, password);
                await db.Exec("insert into profiles (id, full_name, email, phone, role, role_id) values (@uid, @name, @email, @phone, @role, @roleId)",
                    new { uid, name, email = email == "" ? null : email, phone, role, roleId }, tx);
                return uid;
            });
            if (email != "") mail.Queue(email, $"حسابك على نظام {await settings.NameAr()}", $"مرحبًا {name}",
                $"""
                <p>تم إنشاء حسابك على نظام إدارة المركز.</p><p><b>رقم الدخول (الموبايل):</b> <span dir="ltr">{Mailer.Esc(phone)}</span>{(generated ? $"<br/><b>كلمة المرور المؤقتة:</b> <span dir=\"ltr\">{Mailer.Esc(password)}</span>" : "")}</p>
                <p style="color:#6b7280;font-size:13px">Your account has been created. Please change your password after signing in.</p>
                """, ("تسجيل الدخول / Sign in", $"{mail.SiteUrl}/login"));
            await notify.Log(s, "user.created", "user", uid.ToString(), details: new { email, role });
            return null;
        }, "u.created"));

        g.MapPost("/user-update", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            var id = f.Id("id");
            var parsed = await ParseRole(db, f.S("role"), s);
            var active = f.On("active");
            var newRoleId = parsed?.roleId?.ToString();
            if (id == s.UserId && (!active || (parsed is not null && parsed.Value.role != s.Role) || (parsed is not null && newRoleId != s.RoleId))) throw Fail.With("u.self");
            var curRole = await db.Scalar<string>("select role from profiles where id = @id", new { id }) ?? throw Fail.With("c.error");
            // Non-admins can neither touch admin accounts nor promote anyone to admin.
            if (!s.IsAdmin && (curRole == "admin" || parsed?.role == "admin")) throw Fail.With("c.not_allowed");
            var setRole = parsed is not null && curRole != "student";
            var phone = f.S("phone") is { } rawPhone ? Phones.Normalize(rawPhone) : null;
            if (phone is not null && !Phones.Valid(phone)) throw Fail.With("u.bad_phone");
            if (phone is not null)
            {
                try { await db.Exec("update app_users set phone = @phone where id = @id", new { phone, id }); }
                catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("u.phone_exists"); }
            }
            await db.Exec($"""
                update profiles set full_name = @name, phone = @phone, active = @active
                {(setRole ? ", role = @role, role_id = @roleId" : "")}
                where id = @id
                """, new { name = f.T("full_name"), phone, active, role = parsed?.role, roleId = parsed?.roleId, id });
            // signing out a deactivated user everywhere
            if (!active) await db.Exec("update app_users set token_version = token_version + 1 where id = @id", new { id });
            await notify.Log(s, "user.updated", "user", id.ToString(), details: new { full_name = f.T("full_name"), active, role = parsed?.role });
            return null;
        }));

        g.MapPost("/user-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            var id = f.Id("id");
            if (id == s.UserId) throw Fail.With("u.self");
            var role = await db.Scalar<string>("select role from profiles where id = @id", new { id });
            if (role == "admin" && !s.IsAdmin) throw Fail.With("c.not_allowed");
            await db.Exec("update students set user_id = null where user_id = @id", new { id });
            await db.Exec("delete from app_users where id = @id", new { id });
            await notify.Log(s, "user.deleted", "user", id.ToString());
            return null;
        }));

        g.MapPost("/user-reset", (HttpContext ctx, Db db, Mailer mail) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("users.manage");
            var email = f.T("email").ToLowerInvariant();
            var role = await db.Scalar<string>("select role from profiles where lower(email) = @email", new { email });
            if (role == "admin" && !s.IsAdmin) throw Fail.With("c.not_allowed");
            await AuthEndpoints.SendResetLink(db, mail, email);
            return null;
        }, "u.reset_sent"));

        // Staff sets a new password directly: the way back in for accounts that have no recovery e-mail.
        g.MapPost("/user-set-password", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            var password = f.R("password");
            if (password.Length < 8) throw Fail.With("a.weak");
            Guid uid;
            if (f.OptId("student_id") is { } sid)
            {
                s.Need("students.account");
                uid = await db.Scalar<Guid?>("select user_id from students where id = @sid", new { sid }) ?? throw Fail.With("c.error");
            }
            else
            {
                s.Need("users.manage");
                uid = f.Id("user_id");
                var role = await db.Scalar<string>("select role from profiles where id = @uid", new { uid }) ?? throw Fail.With("c.error");
                if (role == "admin" && !s.IsAdmin) throw Fail.With("c.not_allowed");
            }
            await db.Exec("update app_users set password_hash = @h, token_version = token_version + 1 where id = @uid", new { h = Tokens.Hash(password), uid });
            return null;
        }, "u.password_set"));
    }
}

public static class SettingsActions
{
    static readonly string[] Keys = ["site", "theme", "home", "nav", "footer", "translations", "permissions", "finance"];

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/actions").DisableAntiforgery();

        // Saves one settings group. The web app validates the shape against its defaults before sending.
        g.MapPost("/settings-save", (HttpContext ctx, Db db, SettingsStore settings, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            var key = f.T("key");
            if (!Keys.Contains(key)) throw Fail.With("c.error");
            s.Need(key == "permissions" ? "users.manage" : "settings.manage");
            // Editing what other roles may do is an admin-only power (prevents self-escalation).
            if (key == "permissions" && !s.IsAdmin) throw Fail.With("c.not_allowed");
            JsonNode value;
            try { value = JsonNode.Parse(f.R("json")) ?? throw new(); }
            catch { throw Fail.With("c.error"); }
            if (key == "permissions")
            {
                var m = new JsonObject();
                foreach (var r in new[] { "student_affairs", "accountant" })
                    m[r] = new JsonArray(Perms.Valid((value[r] as JsonArray)?.Select(x => x?.GetValue<string>() ?? "")).Select(x => (JsonNode)x).ToArray());
                value = m;
            }
            else if (key == "home" && value["sections"] is not JsonArray) throw Fail.With("c.error");
            else if (key == "nav" && value["items"] is not JsonArray) throw Fail.With("c.error");
            await db.Exec("insert into settings (key, value, updated_at) values (@key, @v::jsonb, now()) on conflict (key) do update set value = excluded.value, updated_at = now()",
                new { key, v = value.ToJsonString() });
            settings.Invalidate();
            await notify.Log(s, "settings.updated", "settings", key);
            return null;
        }));

        g.MapPost("/page-save", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("settings.manage");
            var id = f.OptId("id");
            var title = f.T("title_ar");
            if (title == "") throw Fail.With("c.required");
            var p = new
            {
                id, title, title_en = f.R("title_en"), content_ar = f.R("content_ar"), content_en = f.R("content_en"),
                image_url = f.S("image_url"), slug = SetupActions.Slugify(f.S("slug") ?? f.S("title_en") ?? title),
                published = f.On("published"), nav = f.On("show_in_nav"), sort = (int)f.Num("sort_order"),
            };
            try
            {
                await db.Exec(id is not null
                    ? "update pages set title_ar=@title, title_en=@title_en, content_ar=@content_ar, content_en=@content_en, image_url=@image_url, slug=@slug, published=@published, show_in_nav=@nav, sort_order=@sort, updated_at=now() where id=@id"
                    : "insert into pages (title_ar, title_en, content_ar, content_en, image_url, slug, published, show_in_nav, sort_order) values (@title, @title_en, @content_ar, @content_en, @image_url, @slug, @published, @nav, @sort)", p);
            }
            catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("slug already used / الرابط مستخدم"); }
            return null;
        }));

        g.MapPost("/page-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("settings.manage");
            await db.Exec("delete from pages where id = @id", new { id = f.Id("id") });
            return null;
        }));

        g.MapPost("/test-email", (HttpContext ctx, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("settings.manage");
            var ok = await mail.Send(f.T("to"), $"Test — {await settings.NameEn()}", "بريد تجريبي / Test email", "<p>SMTP يعمل بنجاح ✅ — SMTP works!</p>");
            if (!ok) throw Fail.With("SMTP failed — check SMTP_USER / SMTP_PASS (Gmail App Password)");
            return null;
        }, "set.test_sent"));
    }
}
