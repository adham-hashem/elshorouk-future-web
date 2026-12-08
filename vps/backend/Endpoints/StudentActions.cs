using System.Text.Json.Nodes;
using Dapper;
using Npgsql;
using Elshorouk.Api.Core;

namespace Elshorouk.Api.Endpoints;

public static class StudentActions
{
    static readonly string[] DocKeys = ["photo_path", "id_card_path", "birth_cert_path", "qualification_path"];

    static async Task<JsonObject> ReadCustom(Db db, Form f, JsonObject existing)
    {
        var fields = await db.Rows("select * from custom_fields where active");
        var o = existing.DeepClone().AsObject();
        foreach (var fld in fields)
        {
            var key = fld!["key"]!.GetValue<string>();
            var type = fld["type"]!.GetValue<string>();
            var name = $"cf_{key}";
            JsonNode? v;
            if (type == "checkbox") v = f.R(name) == "on";
            else if (type == "number") v = f.Has(name) && f.R(name) != "" && decimal.TryParse(f.R(name), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var n) ? (JsonNode)n : null;
            else v = f.Has(name) && f.T(name) != "" ? f.T(name) : null;
            var empty = v is null || (v is JsonValue jv && jv.TryGetValue<string>(out var sv) && sv == "");
            if (fld["required"]!.GetValue<bool>() && type != "checkbox" && empty)
                throw Fail.With($"{fld["label_ar"]!.GetValue<string>()} — مطلوب / required");
            o[key] = v;
        }
        return o;
    }

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/actions").DisableAntiforgery();

        g.MapPost("/student-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            var id = f.OptId("id");
            s.Need(id is null ? "students.create" : "students.edit");

            var nid = Nid.Normalize(f.R("national_id"));
            var info = Nid.Parse(nid) ?? throw Fail.With("s.nid_invalid");
            var dup = await db.Scalar<Guid?>("select id from students where national_id = @nid", new { nid });
            if (dup is not null && dup != id) throw Fail.With("s.nid_exists");

            var existingCustom = new JsonObject();
            Guid? prevIntake = null;
            if (id is not null)
            {
                var cur = await db.Row("select custom_data, intake_id from students where id = @id", new { id }) ?? throw Fail.With("c.error");
                existingCustom = cur["custom_data"]?.AsObject() ?? new JsonObject();
                prevIntake = cur["intake_id"] is null ? null : Guid.Parse(cur["intake_id"]!.GetValue<string>());
            }

            var row = new Dictionary<string, object?>
            {
                ["full_name_ar"] = f.T("full_name_ar"),
                ["full_name_en"] = f.S("full_name_en"),
                ["national_id"] = nid,
                ["birth_date"] = info.birthDate,
                ["gender"] = info.gender,
                ["governorate"] = info.govAr,
                ["phone"] = f.T("phone"),
                ["guardian_name"] = f.S("guardian_name"),
                ["guardian_phone"] = f.S("guardian_phone"),
                ["email"] = f.S("email")?.ToLowerInvariant(),
                ["address"] = f.S("address"),
                ["qualification"] = f.S("qualification"),
                ["cert_type"] = f.S("cert_type") is "secondary" or "preparatory" or "primary" or "other" ? f.S("cert_type") : "secondary",
                ["study_mode"] = f.S("study_mode") == "distance" ? "distance" : "regular",
                ["intake_id"] = f.OptId("intake_id")?.ToString(),
                ["notes"] = f.S("notes"),
                ["custom_data"] = (await ReadCustom(db, f, existingCustom)).ToJsonString(),
            };
            if ((string)row["full_name_ar"]! == "" || (string)row["phone"]! == "") throw Fail.With("c.required");
            if (f.S("status") is { } st)
            {
                if (st is not ("active" or "suspended" or "graduated" or "withdrawn")) throw Fail.With("c.error");
                row["status"] = st;
            }
            if (s.Has("students.documents") || id is null)
                foreach (var k in DocKeys)
                    if (f.Has(k))
                    {
                        var p = f.S(k);
                        if (p is not null && !FileStore.IsSafe(p)) throw Fail.With("c.error");
                        row[k] = p;
                    }

            static string Cast(string k) => k switch { "birth_date" => "::date", "intake_id" => "::uuid", "custom_data" => "::jsonb", _ => "" };
            var dp = new DynamicParameters();
            foreach (var (k, v) in row) dp.Add(k, v);

            Guid studentId;
            if (id is not null)
            {
                // keep the student's login phone in step with the file
                var newPhone = Phones.Normalize((string)row["phone"]!);
                if (Phones.Valid(newPhone))
                    try
                    {
                        await db.Exec("update app_users set phone = @p where id = (select user_id from students where id = @id) and phone is distinct from @p", new { p = newPhone, id });
                        await db.Exec("update profiles set phone = @p where student_id = @id", new { p = newPhone, id });
                    }
                    catch (PostgresException e) when (e.SqlState == "23505") { throw Fail.With("u.phone_exists"); }
                dp.Add("id", id);
                await db.Exec($"update students set {string.Join(", ", row.Keys.Select(k => $"{k} = @{k}{Cast(k)}"))} where id = @id", dp);
                studentId = id.Value;
                await notify.Log(s, "student.updated", "student", id.ToString(), id, summary: "تحديث البيانات");
            }
            else
            {
                dp.Add("created_by", s.UserId);
                var cols = row.Keys.ToList();
                var created = await db.Row($"""
                    insert into students ({string.Join(", ", cols)}, created_by, last_activity)
                    values ({string.Join(", ", cols.Select(k => $"@{k}{Cast(k)}"))}, @created_by, 'طالب جديد')
                    returning id, code, full_name_ar
                    """, dp);
                studentId = Guid.Parse(created!["id"]!.GetValue<string>());
                await notify.Log(s, "student.created", "student", studentId.ToString(), studentId, summary: "إنشاء ملف");
                var label = $"{created["full_name_ar"]} ({created["code"]})";
                await notify.Perm(null, Notifier.N("n.new_student", label, link: $"/dashboard/students/{studentId}"), s.UserId);
                if (f.OptId("application_id") is { } appId)
                    await db.Exec("update applications set status = 'converted', student_id = @sid, handled_by = @u where id = @id", new { sid = studentId, u = s.UserId, id = appId });
            }

            // Profile opening fee of the intake (added once)
            if (row["intake_id"] is string intake && Guid.Parse(intake) != prevIntake)
            {
                var fee = await db.Scalar<decimal?>("select profile_fee from intakes where id = @id", new { id = Guid.Parse(intake) }) ?? 0;
                var has = await db.Scalar<bool>("select exists(select 1 from installments where student_id = @sid and kind = 'profile_fee')", new { sid = studentId });
                if (fee > 0 && !has)
                    await db.Exec("""
                        insert into installments (student_id, kind, seq, name_ar, name_en, amount, due_date, refundable)
                        values (@sid, 'profile_fee', 0, 'رسوم فتح ملف', 'Profile opening fee', @fee, current_date, 'non_after_file')
                        """, new { sid = studentId, fee });
            }
            return studentId;
        }));

        g.MapPost("/student-delete", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("students.delete");
            var id = f.Id("id");
            var st = await db.Row("select user_id, full_name_ar, code from students where id = @id", new { id }) ?? throw Fail.With("c.error");
            await db.Tx(async tx =>
            {
                await db.Exec("delete from students where id = @id", new { id }, tx);
                if (st["user_id"]?.GetValue<string>() is { } uid) await db.Exec("delete from app_users where id = @u", new { u = Guid.Parse(uid) }, tx);
                return 0;
            });
            await notify.Log(s, "student.deleted", "student", id.ToString(), details: new { name = st["full_name_ar"]?.GetValue<string>(), code = st["code"]?.GetValue<string>() });
            return null;
        }, "s.deleted"));

        g.MapPost("/student-account", (HttpContext ctx, Db db, Notifier notify, Mailer mail, SettingsStore settings) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("students.account");
            var id = f.Id("id");
            var st = await db.Row("select * from students where id = @id", new { id }) ?? throw Fail.With("c.error");
            var email = st["email"]?.GetValue<string>();
            if (st["user_id"] is not null) return null;
            // the student signs in with the phone number; the password is either typed by staff or generated and e-mailed
            var typed = f.R("password");
            if (typed != "" && typed.Length < 8) throw Fail.With("a.weak");
            if (typed == "" && string.IsNullOrEmpty(email)) throw Fail.With("u.need_password");
            var password = typed != "" ? typed : Tokens.RandomPassword();
            var phone = Phones.Normalize(st["phone"]?.GetValue<string>());
            var name = st["full_name_ar"]!.GetValue<string>();
            await db.Tx(async tx =>
            {
                var uid = await AuthEndpoints.CreateAccount(db, tx, email, phone, password);
                await db.Exec("insert into profiles (id, full_name, email, phone, role, student_id) values (@uid, @name, @email, @phone, 'student', @id)",
                    new { uid, name, email, phone, id }, tx);
                await db.Exec("update students set user_id = @uid where id = @id", new { uid, id }, tx);
                return uid;
            });
            if (!string.IsNullOrEmpty(email) && typed == "") mail.Queue(email, $"حسابك على بوابة الطلاب | {await settings.NameAr()}", $"مرحبًا {name}",
                $"""
                <p>تم إنشاء حسابك على بوابة الطلاب لمتابعة برامجك ومستحقاتك.</p>
                <p><b>رقم الدخول (الموبايل):</b> <span dir="ltr">{Mailer.Esc(phone)}</span><br/><b>كلمة المرور المؤقتة:</b> <span dir="ltr">{Mailer.Esc(password)}</span></p>
                <p style="color:#6b7280;font-size:13px">Your student portal account has been created. Please change your password after signing in.</p>
                """, ("تسجيل الدخول / Sign in", $"{mail.SiteUrl}/login"));
            await notify.Log(s, "student.account_created", "student", id.ToString(), id, summary: "إنشاء حساب بوابة");
            return null;
        }, "s.account_created"));

        // ------------------------------------------------------------ applications
        g.MapPost("/application-status", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("applications.manage");
            var status = f.T("status");
            if (status is not ("new" or "contacted" or "converted" or "rejected")) throw Fail.With("c.error");
            await db.Exec("update applications set status = @status, handled_by = @u where id = @id", new { status, u = s.UserId, id = f.Id("id") });
            return null;
        }));

        g.MapPost("/application-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("applications.manage");
            await db.Exec("delete from applications where id = @id", new { id = f.Id("id") });
            return null;
        }));
    }
}
