using System.Globalization;
using Npgsql;

namespace Elshorouk.Api.Core;

/// <summary>Form helpers mirroring the web app's str()/toNumber() semantics.</summary>
public sealed class Form(IFormCollection f)
{
    public IFormCollection Raw => f;
    public bool Has(string k) => f.ContainsKey(k);

    /// <summary>Trimmed value or null when empty.</summary>
    public string? S(string k)
    {
        var v = f[k].ToString().Trim();
        return v == "" ? null : v;
    }

    /// <summary>Trimmed value ("" when missing).</summary>
    public string T(string k) => f[k].ToString().Trim();

    /// <summary>Raw (untrimmed) value ("" when missing).</summary>
    public string R(string k) => f[k].ToString();

    public bool On(string k) => f[k].ToString() == "on";

    public decimal Num(string k, decimal def = 0) =>
        decimal.TryParse(f[k].ToString().Replace(",", ""), NumberStyles.Float, CultureInfo.InvariantCulture, out var n) ? n : def;

    public string[] All(string k) => f[k].Where(x => !string.IsNullOrEmpty(x)).Select(x => x!).ToArray();

    public Guid Id(string k) => Guid.TryParse(f[k].ToString(), out var g) ? g : throw Fail.With("c.error");

    public Guid? OptId(string k) => Guid.TryParse(f[k].ToString(), out var g) ? g : null;
}

public static class Web
{
    static readonly Dictionary<string, string> Known = new()
    {
        ["AMOUNT_EXCEEDS_REMAINING"] = "f.amount_exceeds",
        ["ORDER_NOT_PENDING"] = "c.error",
        ["PAYMENT_NOT_FOUND"] = "c.error",
        ["INVALID_AMOUNT"] = "c.required",
    };

    /// <summary>Server-action style endpoint: returns { ok, message?, data? } or { ok:false, error }.</summary>
    public static async Task<IResult> Act(HttpContext ctx, Func<Session, Form, Task<object?>> fn, string okKey = "c.saved")
    {
        try
        {
            var s = await ctx.RequestServices.GetRequiredService<Sessions>().Staff(ctx);
            var form = ctx.Request.HasFormContentType ? new Form(await ctx.Request.ReadFormAsync()) : new Form(new FormCollection([]));
            var data = await fn(s, form);
            return Results.Ok(new { ok = true, message = okKey, data });
        }
        catch (Exception e) { return Error(ctx, e); }
    }

    /// <summary>Same as <see cref="Act"/> but without requiring a staff session.</summary>
    public static async Task<IResult> Open(HttpContext ctx, Func<Form, Task<object?>> fn, string okKey = "c.saved")
    {
        try
        {
            var form = ctx.Request.HasFormContentType ? new Form(await ctx.Request.ReadFormAsync()) : new Form(new FormCollection([]));
            var data = await fn(form);
            return Results.Ok(new { ok = true, message = okKey, data });
        }
        catch (Exception e) { return Error(ctx, e); }
    }

    static IResult Error(HttpContext ctx, Exception e)
    {
        switch (e)
        {
            case AppError { Message: Fail.Unauthorized or Fail.Forbidden }:
                return Results.Ok(new { ok = false, error = "c.not_allowed" });
            case AppError a:
                return Results.Ok(new { ok = false, error = a.Message });
            case PostgresException pg:
                foreach (var (k, v) in Known) if (pg.MessageText.Contains(k)) return Results.Ok(new { ok = false, error = v });
                if (pg.SqlState == "22P02") return Results.Ok(new { ok = false, error = "c.error" }); // invalid uuid etc.
                break;
        }
        ctx.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("Api").LogError(e, "action failed");
        return Results.Ok(new { ok = false, error = "c.error", detail = e.Message });
    }

    /// <summary>Read endpoint for pages: JSON body, or 401/403/404.</summary>
    public static async Task<IResult> Data(HttpContext ctx, Func<Session, Task<object?>> fn, params string[] perms)
    {
        try
        {
            var s = await ctx.RequestServices.GetRequiredService<Sessions>().Require(ctx);
            if (perms.Length > 0) s.Need(perms);
            return Results.Ok(await fn(s));
        }
        catch (AppError e) when (e.Message == Fail.Unauthorized) { return Results.Unauthorized(); }
        catch (AppError e) when (e.Message == Fail.Forbidden) { return Results.StatusCode(403); }
        catch (AppError e) when (e.Message == Fail.NotFound) { return Results.NotFound(); }
        catch (PostgresException e) when (e.SqlState == "22P02") { return Results.NotFound(); }
    }

    public static int Page(string? v) => int.TryParse(v, out var p) && p > 0 ? p : 1;

    /// <summary>Escape LIKE wildcards so user input is matched literally.</summary>
    public static string Like(string q) => q.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");

    public static decimal Round(decimal n) => Math.Round(n, 2, MidpointRounding.AwayFromZero);
}
