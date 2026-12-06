using System.Globalization;
using System.Net;
using System.Text.Json.Nodes;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace Elshorouk.Api.Core;

/// <summary>Settings rows (key → jsonb). Cached briefly; invalidated on save.</summary>
public sealed class SettingsStore(Db db)
{
    JsonObject? _cache;
    DateTime _at;
    readonly SemaphoreSlim _lock = new(1, 1);

    public static readonly string[] PublicKeys = ["site", "theme", "home", "nav", "footer", "translations"];

    public async Task<JsonObject> All()
    {
        if (_cache is not null && DateTime.UtcNow - _at < TimeSpan.FromSeconds(30)) return _cache;
        await _lock.WaitAsync();
        try
        {
            if (_cache is not null && DateTime.UtcNow - _at < TimeSpan.FromSeconds(30)) return _cache;
            var rows = await db.Rows("select key, value from settings");
            var o = new JsonObject();
            foreach (var r in rows) o[r!["key"]!.GetValue<string>()] = r["value"]!.DeepClone();
            _cache = o;
            _at = DateTime.UtcNow;
            return o;
        }
        finally { _lock.Release(); }
    }

    public void Invalidate() => _cache = null;

    public async Task<string> Site(string key, string def)
    {
        var v = (await All())["site"]?[key];
        return v is JsonValue jv && jv.TryGetValue<string>(out var s) && s != "" ? s : def;
    }

    public async Task<bool> Finance(string key, bool def)
    {
        var v = (await All())["finance"]?[key];
        return v is JsonValue jv && jv.TryGetValue<bool>(out var b) ? b : def;
    }

    public async Task<string> Theme(string key, string def)
    {
        var v = (await All())["theme"]?[key];
        return v is JsonValue jv && jv.TryGetValue<string>(out var s) && s != "" ? s : def;
    }

    public Task<string> NameAr() => Site("name_ar", "مركز تدريب الشروق فيوتشر");
    public Task<string> NameEn() => Site("name_en", "El Shorouk Future Training Center");
}

public sealed class Mailer(IConfiguration cfg, SettingsStore settings, ILogger<Mailer> log)
{
    public string SiteUrl => (cfg["Site:Url"] ?? "http://localhost:3000").TrimEnd('/');
    public bool Configured => !string.IsNullOrEmpty(cfg["Smtp:User"]) && !string.IsNullOrEmpty(cfg["Smtp:Pass"]);

    public static string Esc(string? s) => WebUtility.HtmlEncode(s ?? "");

    /// <summary>Bilingual branded email. bodyHtml may contain trusted HTML built by the app.</summary>
    public async Task<bool> Send(string to, string subject, string heading, string bodyHtml, (string label, string url)? button = null)
    {
        if (!Configured)
        {
            log.LogWarning("SMTP not configured — email skipped: {Subject}", subject);
            return false;
        }
        var color = await settings.Theme("primary", "#1d4ed8");
        var nameAr = await settings.NameAr();
        var nameEn = await settings.NameEn();
        var phone = await settings.Site("phone", "");
        var email = await settings.Site("email", "");
        var html = $"""
            <!doctype html><html dir="rtl"><body style="margin:0;background:#f4f6fb;font-family:Tahoma,Arial,sans-serif">
            <div style="max-width:560px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
              <div style="background:{Esc(color)};color:#fff;padding:20px 24px;font-size:18px;font-weight:bold">{Esc(nameAr)}<div style="font-size:12px;opacity:.85;font-weight:normal">{Esc(nameEn)}</div></div>
              <div style="padding:24px;color:#111827;line-height:1.8;font-size:15px">
                <h2 style="margin:0 0 12px;font-size:18px">{Esc(heading)}</h2>
                {bodyHtml}
                {(button is { } b ? $"""<p style="margin:24px 0 8px"><a href="{Esc(b.url)}" style="background:{Esc(color)};color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:bold;display:inline-block">{Esc(b.label)}</a></p>""" : "")}
              </div>
              <div style="padding:14px 24px;background:#f9fafb;color:#6b7280;font-size:12px">{Esc(phone)} {(email != "" ? " · " + Esc(email) : "")}</div>
            </div></body></html>
            """;
        try
        {
            var msg = new MimeMessage();
            var from = cfg["Smtp:From"];
            msg.From.Add(string.IsNullOrEmpty(from) ? MailboxAddress.Parse(cfg["Smtp:User"]) : MailboxAddress.Parse(from));
            msg.To.Add(MailboxAddress.Parse(to));
            msg.Subject = subject;
            msg.Body = new TextPart("html") { Text = html };
            using var smtp = new SmtpClient();
            var port = int.TryParse(cfg["Smtp:Port"], out var p) ? p : 465;
            await smtp.ConnectAsync(cfg["Smtp:Host"] ?? "smtp.gmail.com", port, port == 465 ? SecureSocketOptions.SslOnConnect : SecureSocketOptions.StartTlsWhenAvailable);
            await smtp.AuthenticateAsync(cfg["Smtp:User"], cfg["Smtp:Pass"]);
            await smtp.SendAsync(msg);
            await smtp.DisconnectAsync(true);
            return true;
        }
        catch (Exception e)
        {
            log.LogError(e, "sendMail failed");
            return false;
        }
    }

    /// <summary>Send without blocking the request.</summary>
    public void Queue(string to, string subject, string heading, string bodyHtml, (string label, string url)? button = null) =>
        _ = Task.Run(() => Send(to, subject, heading, bodyHtml, button));

    public static string Fmt(decimal n) => n.ToString("#,0.##", CultureInfo.InvariantCulture);
}

public sealed record Note(string TitleAr, string TitleEn, string? BodyAr = null, string? BodyEn = null, string? Link = null);

/// <summary>Notifications + activity log (ported from lib/notify.ts).</summary>
public sealed class Notifier(Db db, SettingsStore settings, Mailer mail)
{
    public static readonly Dictionary<string, (string ar, string en)> Titles = new()
    {
        ["n.new_student"] = ("تم إضافة طالب جديد", "New student added"),
        ["n.enrolled"] = ("تسجيل طالب في برنامج", "Student enrolled in a program"),
        ["n.new_order"] = ("إذن دفع جديد في انتظار التحصيل", "New payment order awaiting collection"),
        ["n.paid"] = ("تم تأكيد دفع", "Payment confirmed"),
        ["n.voided"] = ("تم إلغاء إيصال", "Receipt voided"),
        ["n.new_application"] = ("طلب التحاق جديد من الموقع", "New online application"),
        ["n.order_cancelled"] = ("تم إلغاء إذن دفع", "Payment order cancelled"),
    };

    public static Note N(string key, string? bodyAr = null, string? bodyEn = null, string? link = null)
    {
        var (ar, en) = Titles.TryGetValue(key, out var t) ? t : (key, key);
        return new Note(ar, en, bodyAr, bodyEn ?? bodyAr, link);
    }

    /// <summary>Notify every active staff member that has the permission (null = admins only).</summary>
    public async Task Perm(string? perm, Note n, Guid? except = null)
    {
        var all = await settings.All();
        var users = await db.Rows("""
            select p.id, p.email, p.role, cr.permissions as cr_perms
            from profiles p left join custom_roles cr on cr.id = p.role_id
            where p.active and p.role <> 'student'
            """);
        var targets = users.Where(u =>
        {
            var id = Guid.Parse(u!["id"]!.GetValue<string>());
            if (id == except) return false;
            var role = u["role"]!.GetValue<string>();
            if (perm is null) return role == "admin";
            var cp = (u["cr_perms"] as JsonArray)?.Select(x => x!.GetValue<string>());
            return Perms.For(role, all["permissions"], cp).Contains(perm);
        }).ToList();
        if (targets.Count == 0) return;
        var ids = targets.Select(u => Guid.Parse(u!["id"]!.GetValue<string>())).ToArray();
        await db.Exec("""
            insert into notifications (user_id, title_ar, title_en, body_ar, body_en, link)
            select unnest(@ids), @ta, @te, @ba, @be, @link
            """, new { ids, ta = n.TitleAr, te = n.TitleEn, ba = n.BodyAr, be = n.BodyEn, link = n.Link });
        if (await settings.Finance("staff_email_notifications", false))
            foreach (var u in targets)
                if (u!["email"]?.GetValue<string>() is { Length: > 0 } em)
                    mail.Queue(em, n.TitleAr, n.TitleAr, $"<p>{Mailer.Esc(n.BodyAr)}</p>", n.Link is null ? null : ("فتح", mail.SiteUrl + n.Link));
    }

    public async Task User(Guid? userId, Note n)
    {
        if (userId is null) return;
        await db.Exec("insert into notifications (user_id, title_ar, title_en, body_ar, body_en, link) values (@u, @ta, @te, @ba, @be, @link)",
            new { u = userId, ta = n.TitleAr, te = n.TitleEn, ba = n.BodyAr, be = n.BodyEn, link = n.Link });
    }

    /// <summary>Write to the activity log and bump the student to the top of the list.</summary>
    public async Task Log(Session? s, string action, string? entity = null, string? entityId = null, Guid? studentId = null, object? details = null, string? summary = null)
    {
        var d = details is null ? new JsonObject() : System.Text.Json.JsonSerializer.SerializeToNode(details)!.AsObject();
        if (summary is not null) d["summary"] = summary;
        await db.Exec("""
            insert into activity_log (actor_id, actor_name, action, entity, entity_id, student_id, details)
            values (@actor, @name, @action, @entity, @eid, @sid, @details::jsonb)
            """, new { actor = s?.UserId, name = s?.FullName, action, entity, eid = entityId, sid = studentId, details = d.ToJsonString() });
        if (studentId is not null)
            await db.Exec("update students set last_activity_at = now(), last_activity = @a where id = @id", new { a = summary ?? action, id = studentId });
    }
}
