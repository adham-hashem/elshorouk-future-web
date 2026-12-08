using System.Text.Json.Nodes;
using Elshorouk.Api.Core;
using Npgsql;

namespace Elshorouk.Api.Endpoints;

public static class AuthEndpoints
{
    /// <summary>Creates the login account row (phone = login name, e-mail optional, used only for recovery codes).</summary>
    public static async Task<Guid> CreateAccount(Db db, NpgsqlTransaction tx, string? email, string phone, string password)
    {
        phone = Phones.Normalize(phone);
        if (!Phones.Valid(phone)) throw Fail.With("u.bad_phone");
        try
        {
            return await db.Scalar<Guid>("insert into app_users (email, phone, password_hash) values (@email, @phone, @hash) returning id",
                new { email = string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant(), phone, hash = Tokens.Hash(password) }, tx);
        }
        catch (PostgresException e) when (e.SqlState == "23505")
        {
            throw Fail.With(e.ConstraintName?.Contains("phone") == true ? "u.phone_exists" : "u.email_exists");
        }
    }

    /// <summary>Finds an account by phone number or (for older accounts) e-mail.</summary>
    public static Task<JsonObject?> FindUser(Db db, string ident)
    {
        ident = ident.Trim();
        return ident.Contains('@')
            ? db.Row("select id, email from app_users where email = @v", new { v = ident.ToLowerInvariant() })
            : db.Row("select id, email from app_users where phone = @v", new { v = Phones.Normalize(ident) });
    }

    /// <summary>Generates a one-hour recovery token and emails the link.</summary>
    public static async Task<bool> SendResetLink(Db db, Mailer mail, string email)
    {
        var uid = await db.Scalar<Guid?>("select id from app_users where email = @e", new { e = email.Trim().ToLowerInvariant() });
        if (uid is null) return false;
        var token = Tokens.RandomToken();
        await db.Exec("insert into password_resets (token_hash, user_id, expires_at) values (@h, @u, now() + interval '1 hour')",
            new { h = Tokens.Sha256(token), u = uid });
        var url = $"{mail.SiteUrl}/reset-password?token={token}";
        return await mail.Send(email, "استعادة كلمة المرور | Password reset", "استعادة كلمة المرور",
            "<p>اضغط على الزر لتعيين كلمة مرور جديدة. الرابط صالح لمدة ساعة.</p><p style=\"color:#6b7280;font-size:13px\">Click the button to set a new password. The link is valid for one hour.</p>",
            ("تعيين كلمة المرور / Reset password", url));
    }

    /// <summary>E-mails a 6-digit one-time code (10 minutes). Silent when the e-mail is unknown or a code was sent in the last minute.</summary>
    public static async Task SendOtp(Db db, Mailer mail, string ident, string purpose)
    {
        var user = await FindUser(db, ident);
        if (user is null) return;
        var uid = (Guid?)Guid.Parse(user["id"]!.GetValue<string>());
        var email = user["email"]?.GetValue<string>();
        if (string.IsNullOrEmpty(email)) return; // no recovery e-mail on this account
        var recent = await db.Scalar<bool>("select exists(select 1 from otp_codes where user_id = @u and purpose = @p and created_at > now() - interval '60 seconds')", new { u = uid, p = purpose });
        if (recent) return;
        var code = System.Security.Cryptography.RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        await db.Exec("""
            insert into otp_codes (user_id, purpose, code_hash, attempts, created_at, expires_at)
            values (@u, @p, @h, 0, now(), now() + interval '10 minutes')
            on conflict (user_id, purpose) do update
              set code_hash = excluded.code_hash, attempts = 0, created_at = now(), expires_at = excluded.expires_at
            """, new { u = uid, p = purpose, h = Tokens.Sha256($"{uid}:{purpose}:{code}") });
        mail.Queue(email.Trim(), "رمز التحقق | Verification code", "رمز التحقق",
            $"<p>رمز التحقق الخاص بك:</p><p style=\"font-size:32px;font-weight:900;letter-spacing:8px;direction:ltr\">{code}</p><p>صالح لمدة 10 دقائق. لا تشاركه مع أحد.</p><p style=\"color:#6b7280;font-size:13px\">Your verification code is above. It is valid for 10 minutes — never share it.</p>");
    }

    /// <summary>Sends a code to an address that has no account yet. Returns false when the e-mail could not be sent.</summary>
    public static async Task<bool> SendEmailOtp(Db db, Mailer mail, string email, string purpose)
    {
        email = email.Trim().ToLowerInvariant();
        var recent = await db.Scalar<bool>("select exists(select 1 from signup_otps where email = @e and purpose = @p and created_at > now() - interval '60 seconds')", new { e = email, p = purpose });
        if (recent) throw Fail.With("a.code_wait");
        var code = System.Security.Cryptography.RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
        var sent = await mail.Send(email, "رمز التحقق | Verification code", "رمز التحقق",
            $"<p>رمز التحقق الخاص بك:</p><p style=\"font-size:32px;font-weight:900;letter-spacing:8px;direction:ltr\">{code}</p><p>صالح لمدة 10 دقائق. لا تشاركه مع أحد.</p><p style=\"color:#6b7280;font-size:13px\">Your verification code is above. It is valid for 10 minutes — never share it.</p>");
        if (!sent) return false;
        await db.Exec("""
            insert into signup_otps (email, purpose, code_hash, attempts, created_at, expires_at)
            values (@e, @p, @h, 0, now(), now() + interval '10 minutes')
            on conflict (email, purpose) do update
              set code_hash = excluded.code_hash, attempts = 0, created_at = now(), expires_at = excluded.expires_at
            """, new { e = email, p = purpose, h = Tokens.Sha256($"{email}:{purpose}:{code}") });
        return true;
    }

    public static async Task<bool> CheckEmailOtp(Db db, string email, string purpose, string code)
    {
        email = email.Trim().ToLowerInvariant();
        if (code.Length != 6) return false;
        var row = await db.Row("""
            update signup_otps set attempts = attempts + 1
            where email = @e and purpose = @p and expires_at > now() and attempts < 5
            returning code_hash
            """, new { e = email, p = purpose });
        if (row is null) return false;
        if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                System.Text.Encoding.UTF8.GetBytes(row["code_hash"]!.GetValue<string>()),
                System.Text.Encoding.UTF8.GetBytes(Tokens.Sha256($"{email}:{purpose}:{code}")))) return false;
        await db.Exec("delete from signup_otps where email = @e and purpose = @p", new { e = email, p = purpose });
        return true;
    }

    /// <summary>Checks a code (max 5 attempts, single use). Returns the user id or null.</summary>
    public static async Task<Guid?> CheckOtp(Db db, string ident, string purpose, string code)
    {
        var user = await FindUser(db, ident);
        var uid = user is null ? (Guid?)null : Guid.Parse(user["id"]!.GetValue<string>());
        if (uid is null || code.Length != 6) return null;
        // count the attempt first, so guessing is capped even under concurrency
        var row = await db.Row("""
            update otp_codes set attempts = attempts + 1
            where user_id = @u and purpose = @p and expires_at > now() and attempts < 5
            returning code_hash
            """, new { u = uid, p = purpose });
        if (row is null) return null;
        if (!System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(
                System.Text.Encoding.UTF8.GetBytes(row["code_hash"]!.GetValue<string>()),
                System.Text.Encoding.UTF8.GetBytes(Tokens.Sha256($"{uid}:{purpose}:{code}")))) return null;
        await db.Exec("delete from otp_codes where user_id = @u and purpose = @p", new { u = uid, p = purpose });
        return uid;
    }

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/auth");

        g.MapPost("/login", (HttpContext ctx, Db db, Tokens tokens) => Web.Open(ctx, async f =>
        {
            var ident = (f.S("login") ?? f.T("email")).Trim();
            var password = f.R("password");
            var byEmail = ident.Contains('@');
            var u = await db.Row($"""
                select u.id, u.password_hash, u.token_version, p.role, p.active
                from app_users u left join profiles p on p.id = u.id where {(byEmail ? "u.email" : "u.phone")} = @v
                """, new { v = byEmail ? ident.ToLowerInvariant() : Phones.Normalize(ident) });
            if (u is null || !Tokens.Check(u["password_hash"]!.GetValue<string>(), password)) throw Fail.With("a.invalid");
            if (u["active"]?.GetValue<bool>() != true) throw Fail.With("a.inactive");
            var id = Guid.Parse(u["id"]!.GetValue<string>());
            await db.Exec("update app_users set last_login_at = now() where id = @id", new { id });
            return new { token = tokens.Issue(id, u["token_version"]!.GetValue<int>()), role = u["role"]!.GetValue<string>() };
        }));

        g.MapGet("/me", async (HttpContext ctx, Sessions sessions) =>
            await sessions.Get(ctx) is { } s ? Results.Ok(s.ToJson()) : Results.Unauthorized());

        g.MapPost("/forgot", (HttpContext ctx, Db db, Mailer mail) => Web.Open(ctx, async f =>
        {
            var ident = f.S("login") ?? f.T("email");
            if (ident != "") await SendOtp(db, mail, ident, "reset");
            return null;
        }, "a.code_sent"));

        g.MapGet("/reset/{token}", async (string token, Db db) =>
        {
            var ok = await db.Scalar<bool>("select exists(select 1 from password_resets where token_hash = @h and used_at is null and expires_at > now())",
                new { h = Tokens.Sha256(token) });
            return Results.Ok(new { valid = ok });
        });

        // Set a new password: with a reset token (forgot-password link) or for the signed-in user.
        g.MapPost("/password", (HttpContext ctx, Db db, Tokens tokens, Sessions sessions) => Web.Open(ctx, async f =>
        {
            var p1 = f.R("password");
            if (p1.Length < 8) throw Fail.With("a.weak");
            if (p1 != f.R("confirm")) throw Fail.With("a.mismatch");
            Guid uid;
            var resetToken = f.S("token");
            var otp = f.S("code");
            if (otp is not null)
            {
                uid = await CheckOtp(db, f.S("login") ?? f.T("email"), "reset", otp.Trim()) ?? throw Fail.With("a.code_invalid");
            }
            else if (resetToken is not null)
            {
                var r = await db.Scalar<Guid?>("""
                    update password_resets set used_at = now()
                    where token_hash = @h and used_at is null and expires_at > now() returning user_id
                    """, new { h = Tokens.Sha256(resetToken) });
                uid = r ?? throw Fail.With("a.link_expired");
            }
            else uid = (await sessions.Require(ctx)).UserId;
            // bump the version so every other device is signed out
            var ver = await db.Scalar<int>("update app_users set password_hash = @h, token_version = token_version + 1 where id = @id returning token_version",
                new { h = Tokens.Hash(p1), id = uid });
            var role = await db.Scalar<string>("select role from profiles where id = @id", new { id = uid });
            return new { token = tokens.Issue(uid, ver), dest = role == "student" ? "/portal" : "/dashboard" };
        }, "a.password_updated"));

        g.MapGet("/setup", async (Db db) =>
            Results.Ok(new { hasAdmin = await db.Scalar<bool>("select exists(select 1 from profiles where role = 'admin')") }));

        // One-time bootstrap: creates the first admin when none exists and the secret matches.
        g.MapPost("/setup", (HttpContext ctx, Db db, IConfiguration cfg, Mailer mail) => Web.Open(ctx, async f =>
        {
            var secret = cfg["Setup:Secret"];
            if (string.IsNullOrEmpty(secret) || f.R("secret") != secret) throw Fail.With("c.not_allowed");
            if (await db.Scalar<bool>("select exists(select 1 from profiles where role = 'admin')")) throw Fail.With("setup.exists");
            var email = f.T("email").ToLowerInvariant();
            var phone = Phones.Normalize(f.T("phone"));
            var password = f.R("password");
            var name = f.T("full_name");
            if (password.Length < 8) throw Fail.With("a.weak");
            if (email == "" || name == "") throw Fail.With("c.required");
            if (!Phones.Valid(phone)) throw Fail.With("u.bad_phone");

            // Prove the e-mail is real: step 1 mails a code, step 2 (with the code) creates the admin.
            // When SMTP isn't configured yet there is no way to mail a code, so setup stays possible (the secret still protects it).
            if (mail.Configured)
            {
                var code = f.S("code");
                if (code is null)
                {
                    if (!await SendEmailOtp(db, mail, email, "setup")) throw Fail.With("a.code_send_failed");
                    return new { step = "code" };
                }
                if (!await CheckEmailOtp(db, email, "setup", code.Trim())) throw Fail.With("a.code_invalid");
            }
            await db.Tx(async tx =>
            {
                var id = await CreateAccount(db, tx, email, phone, password);
                await db.Exec("insert into profiles (id, full_name, email, phone, role) values (@id, @name, @email, @phone, 'admin')", new { id, name, email, phone }, tx);
                return id;
            });
            return new { step = "done" };
        }, "setup.done"));
    }
}

public static class PublicEndpoints
{
    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/public");

        // Full settings for the web server (internal key); public keys only for everyone else.
        g.MapGet("/settings", async (HttpContext ctx, SettingsStore settings, IConfiguration cfg) =>
        {
            var all = await settings.All();
            var key = cfg["Internal:Key"];
            if (!string.IsNullOrEmpty(key) && ctx.Request.Headers["X-Internal-Key"] == key) return Results.Ok(all);
            var o = new JsonObject();
            foreach (var k in SettingsStore.PublicKeys) if (all[k] is { } v) o[k] = v.DeepClone();
            return Results.Ok(o);
        });

        g.MapGet("/programs", async (Db db) => Results.Ok(await db.Rows(
            "select * from programs where active and show_on_site order by sort_order, created_at")));

        g.MapGet("/nav-pages", async (Db db) => Results.Ok(await db.Rows(
            "select slug, title_ar, title_en from pages where published and show_in_nav order by sort_order")));

        g.MapGet("/pages/{slug}", async (string slug, Db db) =>
            await db.Row("select * from pages where slug = @slug and published", new { slug }) is { } p ? Results.Ok(p) : Results.NotFound());

        g.MapPost("/apply", (HttpContext ctx, Db db, SettingsStore settings, Notifier notify) => Web.Open(ctx, async f =>
        {
            var site = (await settings.All())["site"];
            if (site?["allow_applications"] is JsonValue v && v.TryGetValue<bool>(out var allowed) && !allowed) throw Fail.With("ap.closed");
            if (f.T("website") != "") return null; // honeypot
            var name = Cut(f.T("full_name"), 150);
            var phone = Cut(f.T("phone"), 30);
            if (name.Length < 3 || phone.Length < 8) throw Fail.With("c.required");
            var nid = Nid.Normalize(f.R("national_id"));
            await db.Exec("""
                insert into applications (full_name, phone, email, national_id, program_id, message)
                values (@name, @phone, @email, @nid, @program::uuid, @message)
                """, new
            {
                name, phone,
                email = Cut(f.T("email"), 150) is { Length: > 0 } e ? e : null,
                nid = nid == "" ? null : nid,
                program = f.OptId("program_id")?.ToString(),
                message = Cut(f.T("message"), 2000) is { Length: > 0 } m ? m : null,
            });
            await notify.Perm("applications.manage", Notifier.N("n.new_application", $"{name} — {phone}", link: "/dashboard/applications"));
            return null;
        }, "ap.sent"));
    }

    static string Cut(string s, int n) => s.Length > n ? s[..n] : s;
}

public static class NotificationEndpoints
{
    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/api/notifications");

        g.MapGet("/bell", (HttpContext ctx, Db db) => Web.Data(ctx, async s => new
        {
            unread = await db.Count("select count(*) from notifications where user_id = @u and read_at is null", new { u = s.UserId }),
            items = await db.Rows("select * from notifications where user_id = @u order by created_at desc limit 12", new { u = s.UserId }),
        }));

        g.MapGet("/", (HttpContext ctx, Db db, string? f) => Web.Data(ctx, async s => await db.Rows($"""
            select * from notifications where user_id = @u
            {(f == "unread" ? "and read_at is null" : f == "read" ? "and read_at is not null" : "")}
            order by created_at desc limit 200
            """, new { u = s.UserId })));

        // body: id ("all" or uuid), unread ("1" to mark as unread)
        g.MapPost("/read", async (HttpContext ctx, Db db, Sessions sessions) =>
        {
            var s = await sessions.Get(ctx);
            if (s is null) return Results.Ok(new { ok = false, error = "UNAUTHORIZED" });
            var f = new Form(await ctx.Request.ReadFormAsync());
            var id = f.T("id");
            var unread = f.R("unread") == "1";
            if (id == "all")
                await db.Exec("update notifications set read_at = now() where user_id = @u and read_at is null", new { u = s.UserId });
            else if (Guid.TryParse(id, out var nid))
                await db.Exec($"update notifications set read_at = {(unread ? "null" : "now()")} where user_id = @u and id = @id", new { u = s.UserId, id = nid });
            return Results.Ok(new { ok = true });
        });
    }
}
