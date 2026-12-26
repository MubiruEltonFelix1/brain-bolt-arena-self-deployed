import { useEffect, useState } from "react";
import { listAdminAudit } from "@/lib/api/admin-audit.functions";
import { ErrorBanner, RefreshButton, Toolbar } from "./ui";

export function AuditSection() {
  const [page, setPage] = useState(0);
  const [attempt, reload] = useState(0);
  const [result, setResult] = useState<Awaited<ReturnType<typeof listAdminAudit>>>();
  const [failed, setFailed] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    setResult(undefined);
    setFailed(false);
    listAdminAudit({ data: { page } })
      .then((r) => {
        if (current) {
          setResult(r);
          setUpdated(Date.now());
        }
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [page, attempt]);
  const refresh = () => reload((i) => i + 1);
  return (
    <section className="space-y-4">
      <Toolbar>
        <p className="text-sm text-foreground/70">Recorded actions · newest first</p>
        <RefreshButton onClick={refresh} busy={!failed && !result} updatedAt={updated} />
      </Toolbar>
      {failed ? (
        <ErrorBanner message="Couldn’t load audit history." onRetry={refresh} />
      ) : !result ? (
        <p role="status">Loading activity…</p>
      ) : !result.events.length ? (
        <p>No actions recorded on this page.</p>
      ) : (
        <ol className="divide-y divide-border rounded-xl border border-border bg-card">
          {result.events.map((e) => (
            <li key={e.id} className="grid gap-2 p-4 text-sm sm:grid-cols-3">
              <strong className="break-words">{e.action}</strong>
              <span className="break-words text-foreground/70">
                {e.resource_type} · Actor {e.actor}
              </span>
              <time className="text-foreground/70 sm:text-right" dateTime={e.created_at}>
                {new Date(e.created_at).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center justify-between text-sm [&>button]:p-3 [&>button]:text-volt [&>button:disabled]:opacity-40">
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          Previous
        </button>
        Page {page + 1}
        <button disabled={!result?.more} onClick={() => setPage(page + 1)}>
          Next
        </button>
      </div>
    </section>
  );
}
