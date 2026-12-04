using System.Data;
using System.Text.Json.Nodes;
using Dapper;
using Npgsql;

namespace Elshorouk.Api.Core;

/// <summary>Thin Dapper wrapper. Queries return JSON built by PostgreSQL itself, so API responses
/// keep the exact snake_case shapes (and nested objects) the web app already uses.</summary>
public sealed class Db(NpgsqlDataSource ds)
{
    public NpgsqlDataSource Source => ds;

    public async Task<NpgsqlConnection> Open() => await ds.OpenConnectionAsync();

    /// <summary>All rows of <paramref name="sql"/> as a JSON array.</summary>
    public async Task<JsonArray> Rows(string sql, object? p = null, IDbTransaction? tx = null)
    {
        var text = await Scalar<string>($"with x as ({sql}) select coalesce(json_agg(x), '[]'::json)::text from x", p, tx);
        return JsonNode.Parse(text ?? "[]")!.AsArray();
    }

    /// <summary>First row of <paramref name="sql"/> as a JSON object (or null).</summary>
    public async Task<JsonObject?> Row(string sql, object? p = null, IDbTransaction? tx = null)
    {
        var text = await Scalar<string>($"with x as ({sql}) select row_to_json(x)::text from x limit 1", p, tx);
        return text is null ? null : JsonNode.Parse(text)!.AsObject();
    }

    /// <summary>A query that already returns one json/jsonb value.</summary>
    public async Task<JsonNode?> Json(string sql, object? p = null)
    {
        var text = await Scalar<string>($"select ({sql})::text", p);
        return text is null ? null : JsonNode.Parse(text);
    }

    public async Task<T?> Scalar<T>(string sql, object? p = null, IDbTransaction? tx = null)
    {
        if (tx is not null) return await tx.Connection!.ExecuteScalarAsync<T>(sql, p, tx);
        await using var c = await Open();
        return await c.ExecuteScalarAsync<T>(sql, p);
    }

    public async Task<int> Exec(string sql, object? p = null, IDbTransaction? tx = null)
    {
        if (tx is not null) return await tx.Connection!.ExecuteAsync(sql, p, tx);
        await using var c = await Open();
        return await c.ExecuteAsync(sql, p);
    }

    public async Task<long> Count(string sql, object? p = null) => await Scalar<long>(sql, p);

    /// <summary>Run <paramref name="fn"/> inside a transaction (committed when it returns).</summary>
    public async Task<T> Tx<T>(Func<NpgsqlTransaction, Task<T>> fn)
    {
        await using var c = await Open();
        await using var tx = await c.BeginTransactionAsync();
        var r = await fn(tx);
        await tx.CommitAsync();
        return r;
    }

    public async Task Migrate()
    {
        using var s = typeof(Db).Assembly.GetManifestResourceStream("schema.sql")!;
        using var reader = new StreamReader(s);
        var sql = await reader.ReadToEndAsync();
        await using var c = await Open();
        // serialize concurrent starts
        await c.ExecuteAsync("select pg_advisory_lock(424242)");
        try { await c.ExecuteAsync(sql); }
        finally { await c.ExecuteAsync("select pg_advisory_unlock(424242)"); }
    }
}

/// <summary>Business error whose message is a translation key understood by the web app.</summary>
public sealed class AppError(string key) : Exception(key);

public static class Fail
{
    public static AppError With(string key) => new(key);
    public const string Unauthorized = "UNAUTHORIZED";
    public const string Forbidden = "FORBIDDEN";
    public const string NotFound = "NOT_FOUND";
}

public static class PgErrors
{
    public static bool IsUnique(Exception e) => e is PostgresException { SqlState: "23505" };
}
