using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Elshorouk.Api.Core;
using Microsoft.AspNetCore.StaticFiles;

namespace Elshorouk.Api.Endpoints;

/// <summary>Uploaded files on the VPS disk. "public" = logo/program/page images; "documents" = private student files,
/// served only through short-lived signed URLs (like Supabase signed URLs).</summary>
public sealed partial class FileStore(IConfiguration cfg, Tokens tokens)
{
    public string Root { get; } = Path.GetFullPath(cfg["Storage:Root"] ?? Path.Combine(AppContext.BaseDirectory, "uploads"));
    static readonly string[] Allowed = ["jpg", "jpeg", "png", "webp", "gif", "pdf", "svg", "ico", "doc", "docx"];
    public const long MaxBytes = 10 * 1024 * 1024;

    [GeneratedRegex(@"^(students|site)/\d{4}-\d{2}/[0-9a-f\-]{36}\.[a-z0-9]{2,5}$")]
    private static partial Regex SafePath();

    public static bool IsSafe(string? p) => p is not null && SafePath().IsMatch(p);

    public string FullPath(string bucket, string path) => Path.Combine(Root, bucket, path.Replace('/', Path.DirectorySeparatorChar));

    public async Task<string> Save(string bucket, IFormFile file)
    {
        var ext = Path.GetExtension(file.FileName).TrimStart('.').ToLowerInvariant();
        ext = Regex.Replace(ext, "[^a-z0-9]", "");
        if (!Allowed.Contains(ext)) throw Fail.With("BAD_TYPE");
        if (file.Length > MaxBytes) throw Fail.With("FILE_TOO_LARGE");
        var now = DateTime.UtcNow;
        var path = $"{(bucket == "documents" ? "students" : "site")}/{now:yyyy-MM}/{Guid.NewGuid()}.{ext}";
        var full = FullPath(bucket, path);
        Directory.CreateDirectory(Path.GetDirectoryName(full)!);
        await using var fs = File.Create(full);
        await file.CopyToAsync(fs);
        return path;
    }

    public static string PublicUrl(string path) => $"/api/files/public/{path}";

    /// <summary>Signed URL valid for one hour.</summary>
    public string SignedUrl(string path)
    {
        var exp = DateTimeOffset.UtcNow.AddHours(1).ToUnixTimeSeconds();
        return $"/api/files/doc?p={Uri.EscapeDataString(path)}&e={exp}&s={tokens.Sign(path + "|" + exp)}";
    }

    /// <summary>Signed URLs for a student's documents keyed by field (photo_path, id_card_path, …, cf_&lt;key&gt;).</summary>
    public JsonObject DocUrls(JsonObject? student, JsonArray? fields)
    {
        var o = new JsonObject();
        if (student is null) return o;
        foreach (var k in new[] { "photo_path", "id_card_path", "birth_cert_path", "qualification_path" })
            if (student[k]?.GetValue<string>() is { } p && IsSafe(p)) o[k] = SignedUrl(p);
        foreach (var f in fields ?? [])
        {
            var type = f!["type"]?.GetValue<string>();
            var key = f["key"]!.GetValue<string>();
            if ((type == "image" || type == "file") && student["custom_data"]?[key] is JsonValue v && v.TryGetValue<string>(out var p) && IsSafe(p))
                o[$"cf_{key}"] = SignedUrl(p);
        }
        return o;
    }

    public static void Map(WebApplication app)
    {
        var types = new FileExtensionContentTypeProvider();

        app.MapPost("/api/files/upload", async (HttpContext ctx, Sessions sessions, FileStore store) =>
        {
            var s = await sessions.Get(ctx);
            if (s is null || s.Role == "student") return Results.Ok(new { ok = false, error = "UNAUTHORIZED" });
            var form = await ctx.Request.ReadFormAsync();
            var bucket = form["bucket"].ToString() == "public" ? "public" : "documents";
            var ok = bucket == "documents"
                ? new[] { "students.create", "students.edit", "students.documents" }.Any(s.Has)
                : new[] { "settings.manage", "programs.manage" }.Any(s.Has);
            if (!ok) return Results.Ok(new { ok = false, error = "FORBIDDEN" });
            var file = form.Files.GetFile("file");
            if (file is null) return Results.Ok(new { ok = false, error = "NO_FILE" });
            try
            {
                var path = await store.Save(bucket, file);
                return Results.Ok(new { ok = true, path, publicUrl = bucket == "public" ? PublicUrl(path) : null, previewUrl = bucket == "public" ? PublicUrl(path) : store.SignedUrl(path) });
            }
            catch (AppError e) { return Results.Ok(new { ok = false, error = e.Message }); }
        }).DisableAntiforgery();

        app.MapGet("/api/files/public/{**path}", (string path, FileStore store) =>
        {
            if (!IsSafe(path)) return Results.NotFound();
            var full = store.FullPath("public", path);
            if (!File.Exists(full)) return Results.NotFound();
            types.TryGetContentType(full, out var ct);
            return Results.File(full, ct ?? "application/octet-stream", enableRangeProcessing: true,
                lastModified: File.GetLastWriteTimeUtc(full));
        });

        app.MapGet("/api/files/doc", (string p, long e, string s, FileStore store, Tokens tokens, HttpContext ctx) =>
        {
            if (!IsSafe(p) || e < DateTimeOffset.UtcNow.ToUnixTimeSeconds() || !tokens.Verify(p + "|" + e, s)) return Results.NotFound();
            var full = store.FullPath("documents", p);
            if (!File.Exists(full)) return Results.NotFound();
            types.TryGetContentType(full, out var ct);
            ctx.Response.Headers.CacheControl = "private, max-age=3600";
            ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
            // SVGs can carry scripts: never render them inline from the private bucket
            var inline = ct is not null && ct != "image/svg+xml";
            return Results.File(full, ct ?? "application/octet-stream", inline ? null : Path.GetFileName(full));
        });
    }
}

public static class Nid
{
    static readonly Dictionary<string, (string ar, string en)> Govs = new()
    {
        ["01"] = ("القاهرة", "Cairo"), ["02"] = ("الإسكندرية", "Alexandria"), ["03"] = ("بورسعيد", "Port Said"),
        ["04"] = ("السويس", "Suez"), ["11"] = ("دمياط", "Damietta"), ["12"] = ("الدقهلية", "Dakahlia"),
        ["13"] = ("الشرقية", "Sharqia"), ["14"] = ("القليوبية", "Qalyubia"), ["15"] = ("كفر الشيخ", "Kafr El Sheikh"),
        ["16"] = ("الغربية", "Gharbia"), ["17"] = ("المنوفية", "Monufia"), ["18"] = ("البحيرة", "Beheira"),
        ["19"] = ("الإسماعيلية", "Ismailia"), ["21"] = ("الجيزة", "Giza"), ["22"] = ("بني سويف", "Beni Suef"),
        ["23"] = ("الفيوم", "Fayoum"), ["24"] = ("المنيا", "Minya"), ["25"] = ("أسيوط", "Assiut"),
        ["26"] = ("سوهاج", "Sohag"), ["27"] = ("قنا", "Qena"), ["28"] = ("أسوان", "Aswan"), ["29"] = ("الأقصر", "Luxor"),
        ["31"] = ("البحر الأحمر", "Red Sea"), ["32"] = ("الوادي الجديد", "New Valley"), ["33"] = ("مطروح", "Matrouh"),
        ["34"] = ("شمال سيناء", "North Sinai"), ["35"] = ("جنوب سيناء", "South Sinai"), ["88"] = ("خارج الجمهورية", "Abroad"),
    };

    public static string Normalize(string raw) =>
        new((raw ?? "").Select(c => c is >= '٠' and <= '٩' ? (char)('0' + (c - '٠')) : c).Where(char.IsAsciiDigit).ToArray());

    /// <summary>Egyptian national ID (14 digits): C YYMMDD GG SSSS(gender) K.</summary>
    public static (string birthDate, string gender, string govAr)? Parse(string raw)
    {
        var id = Normalize(raw);
        if (id.Length != 14) return null;
        var century = id[0] == '2' ? 1900 : id[0] == '3' ? 2000 : 0;
        if (century == 0) return null;
        var y = century + int.Parse(id[1..3]);
        var m = int.Parse(id[3..5]);
        var d = int.Parse(id[5..7]);
        if (m is < 1 or > 12 || d < 1 || d > DateTime.DaysInMonth(y, m)) return null;
        var date = new DateOnly(y, m, d);
        if (date > DateOnly.FromDateTime(DateTime.UtcNow)) return null;
        if (!Govs.TryGetValue(id[7..9], out var gov)) return null;
        return (date.ToString("yyyy-MM-dd"), (id[12] - '0') % 2 == 1 ? "male" : "female", gov.ar);
    }
}
