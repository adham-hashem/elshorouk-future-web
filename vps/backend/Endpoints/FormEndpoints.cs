using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using DocumentFormat.OpenXml;
using DocumentFormat.OpenXml.Packaging;
using DocumentFormat.OpenXml.Wordprocessing;
using Elshorouk.Api.Core;

namespace Elshorouk.Api.Endpoints;

/// <summary>
/// The application file a student signs. One template (text / page images with placed fields / Word with {{placeholders}})
/// is printed per student with the student's data filled in and the signature areas left blank.
/// </summary>
public static partial class ApplicationForm
{
    /// <summary>Placeholder keys (English key, Arabic alias). Both work inside {{ }}.</summary>
    public static readonly (string key, string ar)[] Keys =
    [
        ("full_name_ar", "الاسم"), ("full_name_en", "الاسم_بالانجليزي"), ("national_id", "الرقم_القومي"), ("birth_date", "تاريخ_الميلاد"),
        ("gender", "النوع"), ("governorate", "المحافظة"), ("phone", "الموبايل"), ("guardian_name", "ولي_الأمر"),
        ("guardian_phone", "موبايل_ولي_الأمر"), ("email", "الايميل"), ("address", "العنوان"), ("qualification", "المؤهل"),
        ("cert_type", "نوع_المؤهل"), ("study_mode", "نظام_الدراسة"), ("code", "كود_الطالب"), ("program", "البرنامج"),
        ("intake", "الدفعة"), ("academic_year", "العام_الدراسي"), ("price", "سعر_البرنامج"), ("discount", "الخصم"),
        ("net", "الصافي"), ("profile_fee", "رسوم_الملف"), ("today", "التاريخ"),
    ];

    [GeneratedRegex(@"\{\{\s*([^{}]+?)\s*\}\}")]
    private static partial Regex Placeholder();

    static string Str(JsonNode? n) => n is null ? "" : n.ToString();

    static string Date(JsonNode? n)
    {
        var s = Str(n);
        return DateTime.TryParse(s, out var d) ? d.ToString("dd/MM/yyyy") : s;
    }

    static string Money(decimal v) => v.ToString("#,0.##", System.Globalization.CultureInfo.InvariantCulture);

    /// <summary>Every placeholder → printable value for one student.</summary>
    public static async Task<Dictionary<string, string>?> Values(Db db, Guid id)
    {
        var st = await db.Row("select * from students where id = @id", new { id });
        if (st is null) return null;
        var en = await db.Row("""
            select p.name_ar as program, i.name_ar as intake, y.name as academic_year, e.price, e.discount
            from enrollments e join programs p on p.id = e.program_id join intakes i on i.id = e.intake_id
              left join academic_years y on y.id = i.academic_year_id
            where e.student_id = @id and e.status <> 'cancelled' order by e.created_at desc limit 1
            """, new { id });
        var fee = await db.Scalar<decimal?>("select amount from installments where student_id = @id and kind = 'profile_fee' limit 1", new { id }) ?? 0;
        var price = en?["price"]?.GetValue<decimal>() ?? 0;
        var discount = en?["discount"]?.GetValue<decimal>() ?? 0;

        var v = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["full_name_ar"] = Str(st["full_name_ar"]), ["full_name_en"] = Str(st["full_name_en"]), ["national_id"] = Str(st["national_id"]),
            ["birth_date"] = Date(st["birth_date"]),
            ["gender"] = Str(st["gender"]) switch { "male" => "ذكر", "female" => "أنثى", _ => "" },
            ["governorate"] = Str(st["governorate"]), ["phone"] = Str(st["phone"]), ["guardian_name"] = Str(st["guardian_name"]),
            ["guardian_phone"] = Str(st["guardian_phone"]), ["email"] = Str(st["email"]), ["address"] = Str(st["address"]),
            ["qualification"] = Str(st["qualification"]),
            ["cert_type"] = Str(st["cert_type"]) switch { "preparatory" => "إعدادية", "primary" => "ابتدائية", "other" => "أخرى", _ => "ثانوية / مؤهل متوسط" },
            ["study_mode"] = Str(st["study_mode"]) == "distance" ? "انتساب" : "انتظام",
            ["code"] = Str(st["code"]),
            ["program"] = Str(en?["program"]), ["intake"] = Str(en?["intake"]), ["academic_year"] = Str(en?["academic_year"]),
            ["price"] = en is null ? "" : Money(price), ["discount"] = en is null ? "" : Money(discount), ["net"] = en is null ? "" : Money(price - discount),
            ["profile_fee"] = fee > 0 ? Money(fee) : "",
            ["today"] = DateTime.UtcNow.AddHours(2).ToString("dd/MM/yyyy"),
        };
        // custom fields (text-like ones): {{cf_<key>}}
        var fields = await db.Rows("select key, type from custom_fields where active");
        foreach (var f in fields)
        {
            var type = Str(f!["type"]);
            if (type is "image" or "file") continue;
            var key = Str(f["key"]);
            var val = st["custom_data"]?[key];
            v[$"cf_{key}"] = val is JsonValue jv && jv.TryGetValue<bool>(out var b) ? (b ? "نعم" : "لا") : Str(val);
        }
        return v;
    }

    static string Lookup(Dictionary<string, string> vals, string raw)
    {
        var k = raw.Trim().Replace(' ', '_');
        if (vals.TryGetValue(k, out var hit)) return hit;
        var alias = Keys.FirstOrDefault(x => x.ar == k).key;
        return alias is not null && vals.TryGetValue(alias, out var viaAlias) ? viaAlias : "";
    }

    /// <summary>Fills {{placeholders}} of a Word file; text split over several runs keeps the formatting of the rest.</summary>
    public static byte[] FillDocx(string path, Dictionary<string, string> vals)
    {
        var ms = new MemoryStream();
        using (var src = File.OpenRead(path)) src.CopyTo(ms);
        ms.Position = 0;
        using (var doc = WordprocessingDocument.Open(ms, true))
        {
            var main = doc.MainDocumentPart!;
            void Process(OpenXmlElement? root)
            {
                if (root is null) return;
                foreach (var p in root.Descendants<Paragraph>().ToList())
                {
                    var texts = p.Descendants<Text>().ToList();
                    var full = string.Concat(texts.Select(t => t.Text));
                    if (!full.Contains("{{")) continue;
                    var offs = new int[texts.Count];
                    for (int i = 0, o = 0; i < texts.Count; i++) { offs[i] = o; o += texts[i].Text.Length; }
                    foreach (var m in Placeholder().Matches(full).Reverse())
                    {
                        int start = m.Index, end = m.Index + m.Length;
                        var rep = Lookup(vals, m.Groups[1].Value);
                        var first = true;
                        for (var i = 0; i < texts.Count; i++)
                        {
                            var t = texts[i];
                            int ts = offs[i], te = offs[i] + t.Text.Length;
                            if (te <= start || ts >= end) continue;
                            var keepHead = t.Text[..Math.Max(0, start - ts)];
                            var keepTail = end < te ? t.Text[(end - ts)..] : "";
                            t.Text = keepHead + (first ? rep : "") + keepTail;
                            t.Space = SpaceProcessingModeValues.Preserve;
                            first = false;
                        }
                    }
                }
            }
            Process(main.Document.Body);
            foreach (var h in main.HeaderParts) Process(h.Header);
            foreach (var f in main.FooterParts) Process(f.Footer);
            main.Document.Save();
        }
        return ms.ToArray();
    }

    static JsonArray CleanPages(string raw)
    {
        var res = new JsonArray();
        if (JsonNode.Parse(raw) is not JsonArray arr) return res;
        foreach (var n in arr.Take(12))
        {
            var url = Str(n?["url"]);
            if (!url.StartsWith("/api/files/public/") || !FileStore.IsSafe(url["/api/files/public/".Length..])) continue;
            res.Add(new JsonObject { ["url"] = url, ["w"] = Math.Clamp(n!["w"]?.GetValue<int>() ?? 1240, 100, 6000), ["h"] = Math.Clamp(n["h"]?.GetValue<int>() ?? 1754, 100, 8000) });
        }
        return res;
    }

    static JsonArray CleanFields(string raw, int pageCount)
    {
        var res = new JsonArray();
        if (JsonNode.Parse(raw) is not JsonArray arr) return res;
        var known = Keys.Select(k => k.key).ToHashSet();
        foreach (var n in arr.Take(200))
        {
            var key = Str(n?["key"]);
            if (!known.Contains(key) && !key.StartsWith("cf_")) continue;
            var page = n!["page"]?.GetValue<int>() ?? 0;
            if (page < 0 || page >= pageCount) continue;
            res.Add(new JsonObject
            {
                ["key"] = key, ["page"] = page,
                ["x"] = Math.Clamp(n["x"]?.GetValue<double>() ?? 0, 0, 100), ["y"] = Math.Clamp(n["y"]?.GetValue<double>() ?? 0, 0, 100),
                ["size"] = Math.Clamp(n["size"]?.GetValue<double>() ?? 12, 6, 40),
                ["align"] = Str(n["align"]) == "l" ? "l" : "r",
            });
        }
        return res;
    }

    public static void Map(WebApplication app)
    {
        var d = app.MapGroup("/api/data");

        d.MapGet("/application-form", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
            new { form = await db.Row("select mode, text_ar, pages, fields, docx_path from application_form where id = 1"), keys = Keys.Select(k => new { k.key, k.ar }) }, "students.view"));

        d.MapGet("/students/{id:guid}/form-values", (HttpContext ctx, Db db, Guid id) => Web.Data(ctx, async s =>
            await Values(db, id) ?? throw Fail.With(Fail.NotFound), "students.view"));

        app.MapPost("/api/actions/application-form-save", (HttpContext ctx, Db db, Notifier notify) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("settings.manage");
            var mode = f.T("mode") is "pdf" or "docx" ? f.T("mode") : "text";
            JsonArray pages, fields;
            try
            {
                pages = CleanPages(f.R("pages") is { Length: > 0 } p ? p : "[]");
                fields = CleanFields(f.R("fields") is { Length: > 0 } q ? q : "[]", pages.Count);
            }
            catch { throw Fail.With("c.error"); }
            var docx = f.S("docx_path");
            if (docx is not null && !FileStore.IsSafe(docx)) throw Fail.With("c.error");
            await db.Exec("""
                update application_form set mode = @mode, text_ar = @text, pages = @pages::jsonb, fields = @fields::jsonb, docx_path = @docx, updated_at = now()
                where id = 1
                """, new { mode, text = f.R("text_ar"), pages = pages.ToJsonString(), fields = fields.ToJsonString(), docx });
            await notify.Log(s, "application_form.saved", "settings", "application_form", summary: "تحديث نموذج ملف التقديم");
            return null;
        }));

        app.MapGet("/api/students/{id:guid}/application-form.docx", async (HttpContext ctx, Db db, FileStore files, Guid id) =>
        {
            try
            {
                var s = await ctx.RequestServices.GetRequiredService<Sessions>().Require(ctx);
                s.Need("students.view");
            }
            catch (AppError) { return Results.StatusCode(403); }
            var path = await db.Scalar<string>("select docx_path from application_form where id = 1 and mode = 'docx'");
            if (path is null || !FileStore.IsSafe(path)) return Results.NotFound();
            var full = files.FullPath("public", path);
            if (!File.Exists(full)) return Results.NotFound();
            var vals = await Values(db, id);
            if (vals is null) return Results.NotFound();
            byte[] bytes;
            try { bytes = FillDocx(full, vals); }
            catch { return Results.Problem("The template is not a valid .docx file (old .doc files are not supported).", statusCode: 422); }
            return Results.File(bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"application-{vals["code"]}.docx");
        });
    }
}
