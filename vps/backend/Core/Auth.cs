using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Identity;

namespace Elshorouk.Api.Core;

public static class Perms
{
    public static readonly string[] All =
    [
        "students.view", "students.create", "students.edit", "students.delete", "students.documents", "students.account",
        "enrollments.manage", "applications.manage", "finance.view", "orders.create", "orders.cancel", "payments.confirm",
        "payments.void", "installments.manage", "programs.manage", "years.manage", "fields.manage", "users.manage",
        "settings.manage", "activity.view",
    ];

    public static readonly Dictionary<string, string[]> Defaults = new()
    {
        ["student_affairs"] = ["students.view", "students.create", "students.edit", "students.documents", "students.account", "enrollments.manage", "applications.manage", "finance.view"],
        ["accountant"] = ["students.view", "finance.view", "payments.confirm", "activity.view"],
    };

    public static IEnumerable<string> Valid(IEnumerable<string>? list) => (list ?? []).Where(All.Contains);

    /// <summary>Permissions of a role. <paramref name="matrix"/> = settings "permissions"; <paramref name="custom"/> = custom role's list.</summary>
    public static HashSet<string> For(string role, JsonNode? matrix, IEnumerable<string>? custom)
    {
        if (role == "admin") return [.. All];
        if (role == "student") return [];
        if (role == "custom") return [.. Valid(custom)];
        if (matrix?[role] is JsonArray arr) return [.. Valid(arr.Select(x => x?.GetValue<string>() ?? ""))];
        return Defaults.TryGetValue(role, out var d) ? [.. d] : [];
    }
}

public sealed record Session(Guid UserId, string? Email, JsonObject Profile, HashSet<string> Perms, JsonObject? RoleName)
{
    public string Role => Profile["role"]!.GetValue<string>();
    public string FullName => Profile["full_name"]?.GetValue<string>() ?? "";
    public string? RoleId => Profile["role_id"]?.GetValue<string>();
    public bool IsAdmin => Role == "admin";
    public bool Has(string p) => Perms.Contains(p);

    public void Need(params string[] perms)
    {
        if (Role == "student") throw Fail.With(Fail.Unauthorized);
        foreach (var p in perms) if (!Perms.Contains(p)) throw Fail.With(Fail.Forbidden);
    }

    public void NeedAny(params string[] perms)
    {
        if (Role == "student" || !perms.Any(Perms.Contains)) throw Fail.With(Fail.Forbidden);
    }

    public object ToJson() => new
    {
        user = new { id = UserId, email = Email },
        profile = Profile,
        perms = Perms.ToArray(),
        roleName = RoleName,
    };
}

/// <summary>Stateless signed session tokens (HMAC-SHA256) + password hashing.</summary>
public sealed class Tokens(IConfiguration cfg)
{
    public const string Cookie = "sf_session";
    readonly byte[] _key = Encoding.UTF8.GetBytes(cfg["Auth:Secret"] is { Length: >= 32 } s ? s : throw new InvalidOperationException("Auth:Secret must be at least 32 characters"));
    static readonly PasswordHasher<object> Hasher = new();
    public static readonly TimeSpan Lifetime = TimeSpan.FromDays(30);

    public string Issue(Guid userId, int version)
    {
        var payload = JsonSerializer.SerializeToUtf8Bytes(new { sub = userId, ver = version, exp = DateTimeOffset.UtcNow.Add(Lifetime).ToUnixTimeSeconds() });
        var body = B64(payload);
        return body + "." + B64(HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(body)));
    }

    public (Guid id, int ver)? Read(string? token)
    {
        if (string.IsNullOrEmpty(token)) return null;
        var dot = token.IndexOf('.');
        if (dot <= 0) return null;
        var body = token[..dot];
        var sig = Unb64(token[(dot + 1)..]);
        if (sig is null || !CryptographicOperations.FixedTimeEquals(sig, HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(body)))) return null;
        try
        {
            using var doc = JsonDocument.Parse(Unb64(body)!);
            var r = doc.RootElement;
            if (r.GetProperty("exp").GetInt64() < DateTimeOffset.UtcNow.ToUnixTimeSeconds()) return null;
            return (r.GetProperty("sub").GetGuid(), r.GetProperty("ver").GetInt32());
        }
        catch { return null; }
    }

    /// <summary>HMAC for short-lived signed file URLs.</summary>
    public string Sign(string data) => B64(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes("file:" + data)));

    public bool Verify(string data, string sig)
    {
        var a = Encoding.ASCII.GetBytes(Sign(data));
        var b = Encoding.ASCII.GetBytes(sig);
        return a.Length == b.Length && CryptographicOperations.FixedTimeEquals(a, b);
    }

    public static string Hash(string password) => Hasher.HashPassword(null!, password);

    public static bool Check(string hash, string password) =>
        Hasher.VerifyHashedPassword(null!, hash, password) != PasswordVerificationResult.Failed;

    public static string RandomPassword() => B64(RandomNumberGenerator.GetBytes(6)) + "7b";

    public static string RandomToken() => B64(RandomNumberGenerator.GetBytes(32));

    public static string Sha256(string s) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(s))).ToLowerInvariant();

    static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    static byte[]? Unb64(string s)
    {
        try
        {
            s = s.Replace('-', '+').Replace('_', '/');
            return Convert.FromBase64String(s.PadRight(s.Length + (4 - s.Length % 4) % 4, '='));
        }
        catch { return null; }
    }
}

/// <summary>Resolves the current user's session from the Bearer header or the session cookie.</summary>
public sealed class Sessions(Db db, Tokens tokens, SettingsStore settings)
{
    public async Task<Session?> Get(HttpContext ctx)
    {
        if (ctx.Items.TryGetValue("session", out var cached)) return cached as Session;
        Session? s = null;
        var auth = ctx.Request.Headers.Authorization.ToString();
        var raw = auth.StartsWith("Bearer ", StringComparison.Ordinal) ? auth[7..] : ctx.Request.Cookies[Tokens.Cookie];
        if (tokens.Read(raw) is { } t)
        {
            var row = await db.Row("""
                select p.id, p.full_name, p.email, p.phone, p.role, p.role_id, p.active, p.student_id,
                       u.email as auth_email, u.token_version,
                       cr.name_ar as cr_name_ar, cr.name_en as cr_name_en, cr.permissions as cr_perms
                from profiles p join app_users u on u.id = p.id
                left join custom_roles cr on cr.id = p.role_id
                where p.id = @id
                """, new { id = t.id });
            if (row is not null && row["active"]!.GetValue<bool>() && row["token_version"]!.GetValue<int>() == t.ver)
            {
                var role = row["role"]!.GetValue<string>();
                var all = await settings.All();
                var customPerms = row["cr_perms"] as JsonArray;
                var perms = Perms.For(role, all["permissions"], customPerms?.Select(x => x!.GetValue<string>()));
                JsonObject? roleName = role == "custom" && row["cr_name_ar"] is not null
                    ? new JsonObject { ["name_ar"] = row["cr_name_ar"]!.DeepClone(), ["name_en"] = row["cr_name_en"]?.DeepClone() }
                    : null;
                var email = row["auth_email"]?.GetValue<string>();
                foreach (var k in new[] { "auth_email", "token_version", "cr_name_ar", "cr_name_en", "cr_perms" }) row.Remove(k);
                s = new Session(t.id, email, row, perms, roleName);
            }
        }
        ctx.Items["session"] = s;
        return s;
    }

    public async Task<Session> Require(HttpContext ctx) => await Get(ctx) ?? throw Fail.With(Fail.Unauthorized);

    public async Task<Session> Staff(HttpContext ctx)
    {
        var s = await Require(ctx);
        if (s.Role == "student") throw Fail.With(Fail.Forbidden);
        return s;
    }
}

/// <summary>Phone numbers are the login name: digits only, Egyptian "+20 / 0020 / 1xxxxxxxxx" forms become 01xxxxxxxxx.</summary>
public static class Phones
{
    public static string Normalize(string? raw)
    {
        var d = Endpoints.Nid.Normalize(raw ?? "");
        if (d.StartsWith("0020")) d = "0" + d[4..];
        else if (d.StartsWith("20") && d.Length == 12) d = "0" + d[2..];
        else if (d.Length == 10 && d[0] == '1') d = "0" + d;
        return d;
    }

    public static bool Valid(string p) => p.Length is >= 8 and <= 15;
}
