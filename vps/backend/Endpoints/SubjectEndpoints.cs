using System.Text.RegularExpressions;
using Elshorouk.Api.Core;

namespace Elshorouk.Api.Endpoints;

/// <summary>Subjects per program (the timetable) and their YouTube lectures (watched by distance-learning students).</summary>
public static class SubjectEndpoints
{
    static readonly Regex Id = new(@"^[A-Za-z0-9_-]{11}$", RegexOptions.Compiled);

    /// <summary>Accepts a YouTube link (watch, youtu.be, embed, shorts, live) or a bare 11-character video id.</summary>
    public static string? YoutubeId(string? raw)
    {
        raw = raw?.Trim();
        if (string.IsNullOrEmpty(raw)) return null;
        if (Id.IsMatch(raw)) return raw;
        if (!Uri.TryCreate(raw.Contains("://") ? raw : "https://" + raw, UriKind.Absolute, out var u)) return null;
        var host = u.Host.ToLowerInvariant();
        if (host.StartsWith("www.")) host = host[4..];
        string? id = null;
        if (host == "youtu.be") id = u.AbsolutePath.Trim('/').Split('/')[0];
        else if (host is "youtube.com" or "m.youtube.com" or "youtube-nocookie.com")
        {
            var seg = u.AbsolutePath.Trim('/').Split('/');
            if (seg[0] == "watch") id = System.Web.HttpUtility.ParseQueryString(u.Query)["v"];
            else if (seg.Length > 1 && seg[0] is "embed" or "shorts" or "live" or "v") id = seg[1];
        }
        return id is not null && Id.IsMatch(id) ? id : null;
    }

    public static void Map(WebApplication app)
    {
        var a = app.MapGroup("/api/actions");
        var d = app.MapGroup("/api/data");

        a.MapPost("/subject-save", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            var name = f.T("name_ar");
            if (name == "") throw Fail.With("c.required");
            var p = new { id = f.OptId("id"), program = f.OptId("program_id"), name, en = f.T("name_en"), sched = f.S("schedule"), sort = (int)f.Num("sort_order") };
            if (p.id is null)
            {
                if (p.program is null) throw Fail.With("c.error");
                await db.Exec("insert into subjects (program_id, name_ar, name_en, schedule, sort_order) values (@program, @name, @en, @sched, @sort)", p);
            }
            else await db.Exec("update subjects set name_ar = @name, name_en = @en, schedule = @sched, sort_order = @sort where id = @id", p);
            return null;
        }));

        a.MapPost("/subject-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            await db.Exec("delete from subjects where id = @id", new { id = f.Id("id") });
            return null;
        }));

        a.MapPost("/lecture-save", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            var title = f.T("title");
            if (title == "") throw Fail.With("c.required");
            var yt = YoutubeId(f.T("url")) ?? throw Fail.With("sub.bad_link");
            var p = new { id = f.OptId("id"), subject = f.OptId("subject_id"), title, yt, sort = (int)f.Num("sort_order") };
            if (p.id is null)
            {
                if (p.subject is null) throw Fail.With("c.error");
                await db.Exec("""
                    insert into lectures (subject_id, title, youtube_id, sort_order)
                    values (@subject, @title, @yt, coalesce(nullif(@sort, 0), (select coalesce(max(sort_order), 0) + 1 from lectures where subject_id = @subject)))
                    """, p);
            }
            else await db.Exec("update lectures set title = @title, youtube_id = @yt, sort_order = @sort where id = @id", p);
            return null;
        }));

        a.MapPost("/lecture-delete", (HttpContext ctx, Db db) => Web.Act(ctx, async (s, f) =>
        {
            s.Need("programs.manage");
            await db.Exec("delete from lectures where id = @id", new { id = f.Id("id") });
            return null;
        }));

        const string Subjects = """
            select s.*, coalesce((select json_agg(l order by l.sort_order, l.created_at) from lectures l where l.subject_id = s.id), '[]') as lectures
            from subjects s
            """;

        d.MapGet("/programs/{id:guid}/subjects", (HttpContext ctx, Db db, Guid id) => Web.Data(ctx, async _ =>
            await db.Rows($"{Subjects} where s.program_id = @id order by s.sort_order, s.created_at", new { id }), "programs.manage"));

        // student portal: the timetable for every student, the lectures only for distance-learning students
        d.MapGet("/my-subjects", (HttpContext ctx, Db db) => Web.Data(ctx, async s =>
        {
            var st = await db.Row("select id, full_name_ar, phone, study_mode from students where user_id = @u", new { u = s.UserId });
            if (st is null) return new { st, programs = new System.Text.Json.Nodes.JsonArray() };
            var sid = Guid.Parse(st["id"]!.GetValue<string>());
            var distance = st["study_mode"]?.GetValue<string>() == "distance";
            var lec = distance ? "(select coalesce(json_agg(json_build_object('id', l.id, 'title', l.title, 'youtube_id', l.youtube_id) order by l.sort_order, l.created_at), '[]'::json) from lectures l where l.subject_id = s.id)" : "'[]'::json";
            var programs = await db.Rows($"""
                select p.id, p.name_ar, p.name_en,
                  coalesce((select json_agg(x order by x.sort_order, x.created_at) from (
                     select s.id, s.name_ar, s.name_en, s.schedule, s.sort_order, s.created_at, {lec} as lectures
                     from subjects s where s.program_id = p.id) x), '[]') as subjects
                from programs p
                where p.id in (select program_id from enrollments where student_id = @sid and status <> 'cancelled')
                """, new { sid });
            return (object)new { st, programs };
        }));
    }
}
