/** Instant skeleton shown while a dashboard page streams in (also what <Link> prefetches). */
export default function DashboardLoading() {
  return (
    <div className="animate-pulse" aria-busy="true">
      <div className="flex items-center justify-between mb-6">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-border" />
          <div className="h-4 w-32 rounded-lg bg-border/70" />
        </div>
        <div className="h-10 w-28 rounded-xl bg-border" />
      </div>
      <div className="card p-4 mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-10 rounded-xl bg-border/70" />)}
      </div>
      <div className="card overflow-hidden">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex items-center gap-4 p-4 border-b border-border last:border-0">
            <div className="size-9 rounded-full bg-border" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-border" />
              <div className="h-3 w-1/4 rounded bg-border/70" />
            </div>
            <div className="h-4 w-20 rounded bg-border/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
