using System.IO.Compression;
using System.Text.RegularExpressions;
using Elshorouk.Api.Core;

namespace Elshorouk.Api.Endpoints;

/// <summary>ZIP archive of the students' uploaded images: one folder per student, named after them.</summary>
public static class ZipEndpoints
{
    static readonly (string col, string name)[] Docs =
        [("photo_path", "photo"), ("id_card_path", "id-card"), ("birth_cert_path", "birth-certificate"), ("qualification_path", "qualification")];

    static string Clean(string s)
    {
        var t = Regex.Replace(s ?? "", @"[\/:*?""<>|\x00-\x1f]", " ").Trim().TrimEnd('.');
        t = Regex.Replace(t, @"\s+", " ");
        return t.Length == 0 ? "student" : t.Length > 60 ? t[..60].Trim() : t;
    }

    public static void Map(WebApplication app)
    {
        app.MapGet("/api/students/export-zip", async (HttpContext ctx, Db db, FileStore files) =>
        {
            try { (await ctx.RequestServices.GetRequiredService<Sessions>().Require(ctx)).Need("students.view"); }
            catch (AppError) { return Results.StatusCode(403); }
            var qs = ctx.Request.Query;
            string? Get(string k) => qs.TryGetValue(k, out var v) ? v.ToString() : null;
            var f = new DataEndpoints.StudentFilters(Get("q"), Get("program"), Get("intake"), Get("year"), Get("status"), null, null, null, null);
            var all = new List<System.Text.Json.Nodes.JsonNode>();
            for (var p = 1; p <= 200; p++)
            {
                var (rows, total, _) = await DataEndpoints.SearchStudents(db, f, 500, false, p);
                foreach (var r in rows) all.Add(r!.DeepClone());
                if (all.Count >= total || rows.Count == 0) break;
            }
            var ids = all.Select(r => Guid.Parse(r!["id"]!.GetValue<string>())).ToArray();
            var docs = ids.Length == 0 ? new System.Text.Json.Nodes.JsonArray() : await db.Rows(
                "select id, code, full_name_ar, photo_path, id_card_path, birth_cert_path, qualification_path from students where id = any(@ids) order by code", new { ids });

            ctx.Response.ContentType = "application/zip";
            ctx.Response.Headers.ContentDisposition = $"attachment; filename=\"students-files-{DateTime.UtcNow:yyyyMMdd}.zip\"";
            using var zip = new ZipArchive(ctx.Response.BodyWriter.AsStream(), ZipArchiveMode.Create, leaveOpen: true);
            var used = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var r in docs)
            {
                var folder = Clean($"{r!["code"]!.GetValue<string>()} - {r["full_name_ar"]!.GetValue<string>()}");
                var any = false;
                foreach (var (col, name) in Docs)
                {
                    var path = r[col]?.GetValue<string>();
                    if (string.IsNullOrEmpty(path) || !FileStore.IsSafe(path)) continue;
                    var full = files.FullPath("documents", path);
                    if (!File.Exists(full)) continue;
                    var entry = $"{folder}/{name}{Path.GetExtension(full).ToLowerInvariant()}";
                    if (!used.Add(entry)) continue;
                    var e = zip.CreateEntry(entry, CompressionLevel.NoCompression);
                    await using var es = e.Open();
                    await using var fs = File.OpenRead(full);
                    await fs.CopyToAsync(es);
                    any = true;
                }
                if (!any) zip.CreateEntry($"{folder}/");
            }
            return Results.Empty;
        });
    }
}
