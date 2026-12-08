using Elshorouk.Api.Core;
using Elshorouk.Api.Endpoints;
using Microsoft.AspNetCore.HttpOverrides;
using Npgsql;
using System.Threading.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

var cs = builder.Configuration.GetConnectionString("Default")
         ?? throw new InvalidOperationException("ConnectionStrings:Default is not set");

builder.Services.AddSingleton(new NpgsqlDataSourceBuilder(cs).Build());
builder.Services.AddSingleton<Db>();
builder.Services.AddSingleton<Tokens>();
builder.Services.AddSingleton<SettingsStore>();
builder.Services.AddSingleton<Mailer>();
builder.Services.AddSingleton<Notifier>();
builder.Services.AddSingleton<FileStore>();
builder.Services.AddScoped<Sessions>();

// keep snake_case keys exactly as PostgreSQL / the web app use them
builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.PropertyNamingPolicy = null);
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o => o.MultipartBodyLengthLimit = FileStore.MaxBytes + 1024 * 1024);
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = FileStore.MaxBytes + 1024 * 1024);
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownIPNetworks.Clear();
    o.KnownProxies.Clear();
});

// brute-force protection: login / password-reset / setup are limited per visitor IP
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = 429;
    o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
    {
        var path = ctx.Request.Path.Value ?? "";
        if (!HttpMethods.IsPost(ctx.Request.Method) ||
            !(path.EndsWith("/auth/login") || path.EndsWith("/auth/forgot") || path.EndsWith("/auth/setup") || path.EndsWith("/auth/password") || path.Contains("/auth/reset")))
            return RateLimitPartition.GetNoLimiter("-");
        return RateLimitPartition.GetFixedWindowLimiter(
            ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 });
    });
});

var app = builder.Build();
app.UseForwardedHeaders();
app.UseRateLimiter();

// Create / upgrade the database schema on start (retry while PostgreSQL is still booting).
for (var attempt = 1; ; attempt++)
{
    try
    {
        await app.Services.GetRequiredService<Db>().Migrate();
        break;
    }
    catch (Exception e) when (attempt < 30 && e is NpgsqlException or System.Net.Sockets.SocketException)
    {
        app.Logger.LogWarning("Database not ready ({Message}) — retrying…", e.Message);
        await Task.Delay(2000);
    }
}

app.MapGet("/api/health", () => Results.Ok(new { ok = true }));
AuthEndpoints.Map(app);
PublicEndpoints.Map(app);
NotificationEndpoints.Map(app);
FileStore.Map(app);
StudentActions.Map(app);
FinanceActions.Map(app);
SetupActions.Map(app);
SettingsActions.Map(app);
DataEndpoints.Map(app);
ApplicationForm.Map(app);
ZipEndpoints.Map(app);
SubjectEndpoints.Map(app);

app.Run();
