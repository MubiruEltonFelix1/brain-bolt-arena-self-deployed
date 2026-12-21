import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, KeyRound, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { toastError, logActionError } from "@/lib/errors";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { useAdminDialogs } from "./dialogs";
import { HostDetailSheet, type HostSummary } from "./HostDetailSheet";
import { formatDate, formatNumber, plural } from "./format";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Panel,
  Pill,
  RefreshButton,
  Segmented,
  StatCard,
  TableSkeleton,
  Toolbar,
  useDebounced,
  type Accent,
} from "./ui";
import type { HostAccessStats } from "./data-types";

type AuthType = "single" | "bundle" | "time";

type AdminUser = {
  id: string;
  email: string;
  display_name: string | null;
  created_at: string;
  auth_id: string | null;
  authorization_type: AuthType | null;
  remaining_sessions: number | null;
  expires_at: string | null;
  status: "active" | "expired" | "revoked" | "consumed" | null;
  is_active: boolean | null;
};

type HostRequest = {
  id: string;
  user_id: string;
  email: string;
  display_name: string | null;
  organization: string;
  purpose: string;
  expected_participants: string;
  message: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  reviewed_at: string | null;
};

type AccessFilter = "all" | "active" | "lapsed" | "none";

/** admin_list_users returns at most this many rows. */
const RPC_LIMIT = 500;
const PAGE_SIZE = 25;

type Dialogs = ReturnType<typeof useAdminDialogs>;

function accessOf(u: AdminUser): Exclude<AccessFilter, "all"> {
  if (u.is_active) return "active";
  return u.auth_id ? "lapsed" : "none";
}

function accessSummary(u: AdminUser): { label: string; detail: string | null; accent: Accent } {
  if (u.is_active) {
    if (u.authorization_type === "time") {
      return {
        label: "Time-based",
        detail: `until ${formatDate(u.expires_at)}`,
        accent: "volt",
      };
    }
    return {
      label: u.authorization_type === "single" ? "Single game" : "Game bundle",
      detail: `${plural(u.remaining_sessions ?? 0, "game")} left`,
      accent: "volt",
    };
  }
  if (u.status) return { label: u.status, detail: "no active access", accent: "muted" };
  return { label: "No access", detail: null, accent: "muted" };
}

export function UsersSection() {
  const dialogs = useAdminDialogs();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [hostStats, setHostStats] = useState<HostAccessStats | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search.trim(), 300);
  const [filter, setFilter] = useState<AccessFilter>("all");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statsFor, setStatsFor] = useState<HostSummary | null>(null);
  const [requestsVersion, setRequestsVersion] = useState(0);

  const loadUsers = useCallback(async (term: string) => {
    const { data, error: rpcError } = await supabase.rpc("admin_list_users", {
      p_search: term || undefined,
    } as never);
    if (rpcError) {
      logActionError(rpcError, "admin_list_users");
      setError("Users failed to load.");
      return;
    }
    setError(null);
    setUsers((data as AdminUser[] | null) ?? []);
    setUpdatedAt(Date.now());
  }, []);

  const loadHostStats = useCallback(async () => {
    const { data, error: rpcError } = await supabase.rpc("admin_host_stats" as never);
    if (rpcError) {
      logActionError(rpcError, "admin_host_stats");
      return;
    }
    setHostStats(((data as unknown as HostAccessStats[] | null) ?? [])[0] ?? null);
  }, []);

  useEffect(() => {
    void loadHostStats();
  }, [loadHostStats]);

  useEffect(() => {
    setSearching(true);
    void loadUsers(debouncedSearch).finally(() => {
      setSearching(false);
      setLoading(false);
    });
    setPage(0);
  }, [debouncedSearch, loadUsers]);

  useEffect(() => setPage(0), [filter]);

  const reloadAll = useCallback(async () => {
    await Promise.all([loadUsers(debouncedSearch), loadHostStats()]);
  }, [loadUsers, loadHostStats, debouncedSearch]);

  const refresh = async () => {
    setRefreshing(true);
    await reloadAll();
    setRequestsVersion((v) => v + 1);
    setRefreshing(false);
  };

  const counts = useMemo(() => {
    const c = { all: users.length, active: 0, lapsed: 0, none: 0 };
    for (const u of users) c[accessOf(u)] += 1;
    return c;
  }, [users]);

  const filtered = filter === "all" ? users : users.filter((u) => accessOf(u) === filter);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <div className="space-y-6">
      {dialogs.dialogs}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard
          label="Active hosts"
          value={formatNumber(hostStats?.active_hosts)}
          loading={!hostStats}
          icon={KeyRound}
        />
        <StatCard
          label="Single game"
          value={formatNumber(hostStats?.single_hosts)}
          accent="cyan-jolt"
          loading={!hostStats}
        />
        <StatCard
          label="Game bundle"
          value={formatNumber(hostStats?.bundle_hosts)}
          accent="cyan-jolt"
          loading={!hostStats}
        />
        <StatCard
          label="Time-based"
          value={formatNumber(hostStats?.time_hosts)}
          accent="cyan-jolt"
          loading={!hostStats}
        />
        <StatCard
          label="Expiring in 7 days"
          value={formatNumber(hostStats?.expiring_soon)}
          accent={(hostStats?.expiring_soon ?? 0) > 0 ? "amber-spark" : "muted"}
          loading={!hostStats}
        />
      </div>

      <OpenHostingPanel dialogs={dialogs} />

      <HostRequestsPanel
        key={requestsVersion}
        dialogs={dialogs}
        onApproved={() => void reloadAll()}
      />

      <Panel
        eyebrow={
          users.length >= RPC_LIMIT
            ? `First ${RPC_LIMIT} matches · refine your search`
            : "All registered users"
        }
        title={plural(filtered.length, "user")}
        flush
      >
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
          <label className="relative min-w-[220px] flex-1">
            <span className="sr-only">Search users</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/40" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or email"
              className="w-full border border-border bg-background py-2 pl-9 pr-3 font-mono text-sm focus:border-volt focus:outline-none"
            />
          </label>
          <Segmented
            ariaLabel="Filter by hosting access"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: counts.all },
              { value: "active", label: "Can host", count: counts.active },
              { value: "lapsed", label: "Lapsed", count: counts.lapsed },
              { value: "none", label: "No access", count: counts.none },
            ]}
          />
          <RefreshButton
            onClick={() => void refresh()}
            busy={refreshing || searching}
            updatedAt={updatedAt}
          />
        </div>

        {error && (
          <div className="p-4">
            <ErrorBanner message={error} onRetry={() => void refresh()} />
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={8} />
        ) : pageRows.length === 0 ? (
          <EmptyState
            message={
              debouncedSearch ? `No users match "${debouncedSearch}"` : "No users in this group"
            }
          />
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>User</th>
                <th>Joined</th>
                <th>Hosting access</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((u) => {
                const access = accessSummary(u);
                const editing = editingId === u.id;
                return (
                  <Fragment key={u.id}>
                    <tr className={cn(editing && "bg-background/40")}>
                      <td className="max-w-[320px]">
                        <p className="truncate font-sans text-sm text-foreground">
                          {u.display_name || u.email}
                        </p>
                        <p className="truncate text-[11px] text-foreground/45">{u.email}</p>
                      </td>
                      <td className="whitespace-nowrap text-foreground/60">
                        {formatDate(u.created_at)}
                      </td>
                      <td>
                        <Pill accent={access.accent}>{access.label}</Pill>
                        {access.detail && (
                          <span className="ml-2 text-[11px] text-foreground/50">
                            {access.detail}
                          </span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="inline-flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setStatsFor({
                                id: u.id,
                                email: u.email,
                                display_name: u.display_name,
                                created_at: u.created_at,
                              })
                            }
                            className="inline-flex items-center gap-1.5 border border-border px-2.5 py-1.5 text-[10px] uppercase hover:border-cyan-jolt hover:text-cyan-jolt"
                          >
                            <BarChart3 className="size-3.5" /> Stats
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(editing ? null : u.id)}
                            aria-expanded={editing}
                            className={cn(
                              "border px-2.5 py-1.5 text-[10px] uppercase",
                              editing
                                ? "border-volt text-volt"
                                : "border-border hover:border-volt hover:text-volt",
                            )}
                          >
                            {editing ? "Close" : "Access"}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {editing && (
                      <tr>
                        <td
                          colSpan={4}
                          className="bg-background/40"
                          style={{ paddingTop: 0, paddingBottom: 0 }}
                        >
                          <AccessEditor
                            user={u}
                            dialogs={dialogs}
                            onChanged={() => void reloadAll()}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </DataTable>
        )}

        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 font-mono text-[10px] uppercase text-foreground/50">
            <span>
              {safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)} of{" "}
              {filtered.length.toLocaleString()}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPage(safePage - 1)}
                disabled={safePage === 0}
                aria-label="Previous page"
                className="border border-border p-1.5 hover:border-volt hover:text-volt disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPage(safePage + 1)}
                disabled={safePage >= pageCount - 1}
                aria-label="Next page"
                className="border border-border p-1.5 hover:border-volt hover:text-volt disabled:opacity-40"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        )}
      </Panel>

      <HostDetailSheet host={statsFor} onOpenChange={(open) => !open && setStatsFor(null)} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Access editor (inline row)                                         */
/* ------------------------------------------------------------------ */

function defaultExpiry(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function validateFutureDate(v: string): string | null {
  const t = new Date(`${v}T23:59:59`).getTime();
  if (!v || Number.isNaN(t)) return "Enter a valid date.";
  if (t < Date.now()) return "The date must be in the future.";
  return null;
}

function AccessEditor({
  user,
  dialogs,
  onChanged,
}: {
  user: AdminUser;
  dialogs: Dialogs;
  onChanged: () => void;
}) {
  const [type, setType] = useState<AuthType>("single");
  const [sessions, setSessions] = useState(5);
  const [expires, setExpires] = useState(defaultExpiry);
  const [busy, setBusy] = useState(false);
  const hasActive = !!user.auth_id && !!user.is_active;
  const name = user.display_name || user.email;

  const typeLabel = {
    single: "a single game",
    bundle: `${sessions} games`,
    time: `access until ${expires}`,
  }[type];
  const selection = {
    sessions: type === "bundle" ? sessions : type === "single" ? 1 : undefined,
    expiresAt: type === "time" ? new Date(`${expires}T23:59:59`).toISOString() : undefined,
  };

  async function run(label: string, fn: () => PromiseLike<{ error: unknown }>, success: string) {
    setBusy(true);
    try {
      const { error } = await fn();
      if (error) {
        toastError(error, { context: label });
        return;
      }
      toast.success(success);
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function grant() {
    if (type === "time" && validateFutureDate(expires)) {
      toast.error("Choose an expiry date in the future.");
      return;
    }
    if (type === "bundle" && (!Number.isInteger(sessions) || sessions < 1)) {
      toast.error("A bundle needs at least 1 game.");
      return;
    }
    if (hasActive) {
      const ok = await dialogs.confirm({
        title: "Replace current access?",
        description: `${name} already has active hosting access. Granting ${typeLabel} replaces it.`,
        confirmLabel: "Replace access",
      });
      if (!ok) return;
    }
    await run(
      "admin grant host authorization",
      () =>
        supabase.rpc("admin_grant_host_authorization", {
          p_profile_id: user.id,
          p_type: type,
          p_sessions: selection.sessions,
          p_expires_at: selection.expiresAt,
          p_notes: undefined,
        } as never),
      `Granted ${typeLabel} to ${name}`,
    );
  }

  async function addGames() {
    const value = await dialogs.prompt({
      title: "Add games",
      description: `Add games to ${name}'s current allowance (${plural(user.remaining_sessions ?? 0, "game")} left).`,
      label: "Extra games",
      inputType: "number",
      defaultValue: "5",
      min: 1,
      max: 1000,
      confirmLabel: "Add games",
      validate: (v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 1 && n <= 1000
          ? null
          : "Enter a whole number from 1 to 1000.";
      },
    });
    if (value == null) return;
    await run(
      "admin extend host authorization",
      () =>
        supabase.rpc("admin_extend_host_authorization", {
          p_auth_id: user.auth_id!,
          p_add_sessions: Number(value),
          p_new_expires_at: undefined,
        } as never),
      `Added ${plural(Number(value), "game")}`,
    );
  }

  async function extendExpiry() {
    const value = await dialogs.prompt({
      title: "Extend access",
      description: `${name}'s access currently ends ${formatDate(user.expires_at)}.`,
      label: "New end date",
      inputType: "date",
      defaultValue: user.expires_at ? user.expires_at.slice(0, 10) : defaultExpiry(),
      confirmLabel: "Extend",
      validate: validateFutureDate,
    });
    if (value == null) return;
    await run(
      "admin extend host authorization",
      () =>
        supabase.rpc("admin_extend_host_authorization", {
          p_auth_id: user.auth_id!,
          p_add_sessions: undefined,
          p_new_expires_at: new Date(`${value}T23:59:59`).toISOString(),
        } as never),
      `Access extended to ${formatDate(value)}`,
    );
  }

  async function convert() {
    const ok = await dialogs.confirm({
      title: "Convert access type?",
      description: `Change ${name}'s current access to ${typeLabel}.`,
      confirmLabel: "Convert",
    });
    if (!ok) return;
    await run(
      "admin convert host authorization",
      () =>
        supabase.rpc("admin_convert_host_authorization", {
          p_auth_id: user.auth_id!,
          p_type: type,
          p_sessions: selection.sessions,
          p_expires_at: selection.expiresAt,
        } as never),
      "Access converted",
    );
  }

  async function revoke() {
    const ok = await dialogs.confirm({
      title: "Revoke hosting access?",
      description: `${name} will no longer be able to start games. You can grant access again later.`,
      confirmLabel: "Revoke access",
      destructive: true,
    });
    if (!ok) return;
    await run(
      "admin revoke host authorization",
      () => supabase.rpc("admin_revoke_host_authorization", { p_auth_id: user.auth_id! } as never),
      "Access revoked",
    );
  }

  const field =
    "mt-1 w-full border border-border bg-background px-3 py-2 font-mono text-xs focus:border-volt focus:outline-none";

  return (
    <div className="space-y-4 py-4">
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
        <label className="block">
          <span className="text-[10px] uppercase text-foreground/60">Access type</span>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as AuthType)}
            className={cn(field, "uppercase")}
          >
            <option value="single">Single game</option>
            <option value="bundle">Game bundle</option>
            <option value="time">Time-based</option>
          </select>
        </label>
        {type === "bundle" && (
          <label className="block">
            <span className="text-[10px] uppercase text-foreground/60">Games in bundle</span>
            <input
              type="number"
              min={1}
              max={1000}
              value={sessions}
              onChange={(e) => setSessions(Math.max(1, parseInt(e.target.value, 10) || 1))}
              className={field}
            />
          </label>
        )}
        {type === "time" && (
          <label className="block">
            <span className="text-[10px] uppercase text-foreground/60">Access until</span>
            <input
              type="date"
              value={expires}
              onChange={(e) => setExpires(e.target.value)}
              className={field}
            />
          </label>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void grant()}
          className="bg-volt px-4 py-2 font-display text-sm uppercase italic text-background skew-cta disabled:opacity-50 sm:col-start-4"
        >
          {hasActive ? "Replace access" : "Grant access"}
        </button>
      </div>

      {hasActive && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <span className="mr-1 text-[10px] uppercase text-foreground/45">Current access</span>
          {(user.authorization_type === "single" || user.authorization_type === "bundle") && (
            <ActionButton onClick={() => void addGames()} disabled={busy}>
              + Add games
            </ActionButton>
          )}
          {user.authorization_type === "time" && (
            <ActionButton onClick={() => void extendExpiry()} disabled={busy}>
              Extend end date
            </ActionButton>
          )}
          <ActionButton onClick={() => void convert()} disabled={busy}>
            Convert to selected type
          </ActionButton>
          <button
            type="button"
            onClick={() => void revoke()}
            disabled={busy}
            className="border border-pink-shock px-3 py-1.5 text-[10px] uppercase text-pink-shock hover:bg-pink-shock hover:text-background disabled:opacity-50"
          >
            Revoke
          </button>
        </div>
      )}
    </div>
  );
}

function ActionButton({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="border border-border px-3 py-1.5 text-[10px] uppercase hover:border-volt hover:text-volt disabled:opacity-50"
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Open hosting switch                                                */
/* ------------------------------------------------------------------ */

function OpenHostingPanel({ dialogs }: { dialogs: Dialogs }) {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data, error } = await supabase
        .from("platform_settings" as never)
        .select("open_hosting_enabled")
        .eq("id", 1)
        .maybeSingle();
      if (!active) return;
      if (error) {
        setUnavailable(true);
        setLoading(false);
        return;
      }
      setEnabled(
        (data as { open_hosting_enabled?: boolean } | null)?.open_hosting_enabled === true,
      );
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function toggle(next: boolean) {
    if (next) {
      const ok = await dialogs.confirm({
        title: "Let every user host?",
        description:
          "Every signed-in user will be able to create quizzes and start live games without approval or credits.",
        confirmLabel: "Open hosting to all",
      });
      if (!ok) return;
    }
    const prev = enabled;
    setEnabled(next);
    setSaving(true);
    const { error } = await supabase.rpc(
      "admin_set_open_hosting" as never,
      { p_enabled: next } as never,
    );
    setSaving(false);
    if (error) {
      setEnabled(prev);
      toastError(error, { context: "admin set open hosting" });
      return;
    }
    toast.success(
      next
        ? "Open hosting enabled: all signed-in users can host"
        : "Open hosting disabled: individual approval required",
    );
  }

  return (
    <section
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 border bg-card p-4",
        enabled ? "border-volt/40" : "border-border",
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-[10px] uppercase tracking-widest text-foreground/50">
            Platform hosting access
          </p>
          <Pill accent={loading ? "muted" : enabled ? "volt" : "amber-spark"}>
            {loading ? "Loading" : enabled ? "Open to all users" : "Approval required"}
          </Pill>
        </div>
        <p className="font-display text-xl italic uppercase">Let every user host</p>
        <p className="text-xs text-foreground/55">
          {unavailable
            ? "Apply the open-hosting database migration to enable this switch."
            : enabled
              ? "Every signed-in user can create quizzes and start live games without approval or credits."
              : "Only admins, host-role users and users with active access can start live games."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <label
          htmlFor="open-hosting-switch"
          className="font-mono text-xs uppercase text-foreground/70"
        >
          {enabled ? "On" : "Off"}
        </label>
        <Switch
          id="open-hosting-switch"
          checked={enabled}
          disabled={loading || saving || unavailable}
          onCheckedChange={(v) => void toggle(v)}
          aria-label="Let every user host"
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Host requests                                                      */
/* ------------------------------------------------------------------ */

const REQUEST_ACCENT: Record<HostRequest["status"], Accent> = {
  pending: "cyan-jolt",
  approved: "volt",
  rejected: "pink-shock",
};

function HostRequestsPanel({ dialogs, onApproved }: { dialogs: Dialogs; onApproved: () => void }) {
  const [items, setItems] = useState<HostRequest[]>([]);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc(
      "admin_list_host_requests" as never,
      { p_status: filter === "all" ? null : filter } as never,
    );
    if (error) {
      toastError(error, { context: "admin list host requests" });
      return;
    }
    setItems((data as HostRequest[] | null) ?? []);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void load().finally(() => setLoading(false));
  }, [load]);

  async function approve(r: HostRequest) {
    setBusyId(r.id);
    const { error } = await supabase.rpc(
      "admin_approve_host_request" as never,
      { p_request_id: r.id } as never,
    );
    setBusyId(null);
    if (error) return toastError(error, { context: "admin approve host request" });
    toast.success(`Approved ${r.display_name || r.email}: 90-day access granted`);
    void load();
    onApproved();
  }

  async function reject(r: HostRequest) {
    const ok = await dialogs.confirm({
      title: "Reject this request?",
      description: `${r.display_name || r.email} (${r.organization}) will not get hosting access.`,
      confirmLabel: "Reject request",
      destructive: true,
    });
    if (!ok) return;
    setBusyId(r.id);
    const { error } = await supabase.rpc(
      "admin_reject_host_request" as never,
      { p_request_id: r.id } as never,
    );
    setBusyId(null);
    if (error) return toastError(error, { context: "admin reject host request" });
    toast.success("Request rejected");
    void load();
  }

  const pending = items.filter((i) => i.status === "pending").length;

  return (
    <Panel
      eyebrow="Host requests"
      title={
        loading
          ? "Loading"
          : filter === "pending"
            ? pending > 0
              ? plural(pending, "pending request")
              : "No pending requests"
            : plural(items.length, "request")
      }
      className={cn(filter === "pending" && pending > 0 && "border-amber-spark/40")}
      actions={
        <Segmented
          ariaLabel="Filter host requests"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "rejected", label: "Rejected" },
            { value: "all", label: "All" },
          ]}
        />
      }
      flush
    >
      {loading ? (
        <TableSkeleton rows={2} />
      ) : items.length === 0 ? (
        <EmptyState
          message={
            filter === "pending"
              ? "Nobody is waiting for approval"
              : `No ${filter === "all" ? "" : filter} requests`
          }
          icon={UserPlus}
        />
      ) : (
        <ul className="divide-y divide-border">
          {items.map((r) => (
            <li key={r.id} className="flex flex-wrap items-start gap-4 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-base italic uppercase">{r.organization}</p>
                  <Pill accent={REQUEST_ACCENT[r.status]}>{r.status}</Pill>
                </div>
                <p className="truncate font-mono text-[11px] text-foreground/60">
                  {r.display_name ? `${r.display_name} · ` : ""}
                  {r.email}
                </p>
                <p className="font-mono text-[10px] uppercase text-foreground/45">
                  {r.purpose.replace(/_/g, " ")} · {r.expected_participants.replace(/_/g, " ")}{" "}
                  players · requested {formatDate(r.created_at)}
                </p>
                {r.message && (
                  <p className="border-l-2 border-border pl-3 text-xs italic text-foreground/60">
                    {r.message}
                  </p>
                )}
              </div>
              {r.status === "pending" && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => void approve(r)}
                    disabled={busyId === r.id}
                    className="bg-volt px-4 py-2 font-display text-xs uppercase italic text-background skew-cta disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => void reject(r)}
                    disabled={busyId === r.id}
                    className="border border-pink-shock px-4 py-2 font-mono text-xs uppercase text-pink-shock hover:bg-pink-shock hover:text-background disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
