import { AiLab } from "@/components/admin/AiLab";
import { SpotlightAnalytics } from "@/components/admin/SpotlightAnalytics";
import { BarakaEditor } from "@/components/admin/BarakaEditor";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect } from "react";
import { useHostStatus } from "@/hooks/use-host-status";
import { useAuthGate } from "@/hooks/use-auth-gate";
import { LiveScreenState } from "@/components/ConnectionState";
import { MissionControlShell } from "@/components/admin/MissionControlShell";
import { type SectionKey, type AdminSearch, parseAdminSearch } from "@/components/admin/types";
import { OverviewSection } from "@/components/admin/OverviewSection";
import { UsersSection } from "@/components/admin/UsersSection";
import { LiveSessionsSection } from "@/components/admin/LiveSessionsSection";
import { AnalyticsSection } from "@/components/admin/AnalyticsSection";
import { AiSection } from "@/components/admin/AiSection";
import { HealthSection } from "@/components/admin/HealthSection";
import { CampaignListSection } from "@/components/admin/campaigns/CampaignListSection";
import { CampaignDetailSection } from "@/components/admin/campaigns/CampaignDetailSection";
import { FeaturedQuizzesSection } from "@/components/admin/featured-quizzes/FeaturedQuizzesSection";
import { ArenaStatsSection } from "@/components/admin/ArenaStatsSection";
import { AuditSection } from "@/components/admin/AuditSection";

export const Route = createFileRoute("/admin")({
  // The active section lives in the URL (`/admin?section=users`) so it is
  // shareable, survives a refresh, and works with the browser back button.
  validateSearch: (search: Record<string, unknown>): AdminSearch => parseAdminSearch(search),
  component: AdminPage,
});

function AdminPage() {
  // Same guard contract as every protected surface: wait while the session
  // restores, offer a retry when it cannot be checked, redirect guests to
  // sign-in (returning here afterwards).
  const gate = useAuthGate({ reason: "host" });
  const { isAdmin, loading, roleError, refresh } = useHostStatus();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activeSection: SectionKey = search.section ?? "overview";

  const signedIn = !gate.pending && !gate.error && !!gate.user;

  // Signed-in non-admins go back to the normal app. Authorization is still
  // enforced server-side by every admin RPC; this only avoids a dead page.
  useEffect(() => {
    if (signedIn && !loading && !roleError && !isAdmin) {
      void navigate({ to: "/dashboard", replace: true });
    }
  }, [signedIn, loading, roleError, isAdmin, navigate]);

  const openCampaign = useCallback(
    (campaignId: string) =>
      void navigate({ to: "/admin", search: { section: "email", campaign: campaignId } }),
    [navigate],
  );
  const closeCampaign = useCallback(
    () => void navigate({ to: "/admin", search: { section: "email" } }),
    [navigate],
  );

  if (gate.error) {
    return (
      <LiveScreenState
        spinner={false}
        title="Can't confirm your session"
        message={gate.error}
        action={{ label: "TRY AGAIN", onClick: () => void gate.retry() }}
      />
    );
  }

  if (!signedIn || loading) {
    return <LiveScreenState title="Loading Mission Control" />;
  }

  if (roleError) {
    return (
      <LiveScreenState
        spinner={false}
        title="Couldn’t check admin access"
        message="Check your connection and try again."
        action={{ label: "TRY AGAIN", onClick: () => void refresh() }}
      />
    );
  }

  if (!isAdmin) return null;

  return (
    <MissionControlShell activeSection={activeSection} userEmail={gate.user?.email}>
      {renderSection(activeSection, search.campaign, openCampaign, closeCampaign)}
    </MissionControlShell>
  );
}

function renderSection(
  key: SectionKey,
  campaignId: string | undefined,
  openCampaign: (id: string) => void,
  closeCampaign: () => void,
) {
  switch (key) {
    case "overview":
      return <OverviewSection />;
    case "users":
      return <UsersSection />;
    case "live":
      return <LiveSessionsSection />;
    case "analytics":
      return <AnalyticsSection />;
    case "email":
      return campaignId ? (
        <CampaignDetailSection key={campaignId} campaignId={campaignId} onBack={closeCampaign} />
      ) : (
        <CampaignListSection onCampaignSelect={openCampaign} />
      );
    case "ai":
      return <AiSection />;
    case "ai-lab":
      return <AiLab />;
    case "health":
      return <HealthSection />;
    case "featured-quizzes":
      return (
        <>
          <BarakaEditor />
          <FeaturedQuizzesSection />
        </>
      );
    case "spotlight":
      return <SpotlightAnalytics />;
    case "arena-stats":
      return <ArenaStatsSection />;
    case "audit":
      return <AuditSection />;
  }
}
