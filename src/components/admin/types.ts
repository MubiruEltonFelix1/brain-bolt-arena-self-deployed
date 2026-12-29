import type { ComponentType } from "react";
import {
  FlaskConical,
  LayoutDashboard,
  Users,
  Radio,
  BarChart3,
  Mail,
  Brain,
  Activity,
  FileText,
  Trophy,
  Gamepad2,
} from "lucide-react";

/**
 * Every admin section in Mission Control. Keys are stable and double as the
 * URL search param (`/admin?section=users`) so sections are shareable and
 * survive refreshes. Sections that are not implemented are shown as
 * "soon" in the navigation and can never be selected.
 */
export type SectionKey =
  | "overview"
  | "users"
  | "live"
  | "analytics"
  | "email"
  | "ai"
  | "ai-lab"
  | "health"
  | "featured-quizzes"
  | "spotlight"
  | "arena-stats"
  | "audit";

export interface SectionDef {
  key: SectionKey;
  label: string;
  description: string;
  group: "platform" | "operations";
  /** Whether the section renders real data or is not yet available. */
  implemented: boolean;
  icon: ComponentType<{ className?: string }>;
}

export const SECTIONS: Record<SectionKey, SectionDef> = {
  overview: {
    key: "overview",
    label: "Overview",
    description: "What needs attention and how the platform is trending.",
    group: "platform",
    implemented: true,
    icon: LayoutDashboard,
  },
  users: {
    key: "users",
    label: "Users",
    description: "Hosting access, host requests and per-host activity.",
    group: "platform",
    implemented: true,
    icon: Users,
  },
  live: {
    key: "live",
    label: "Live Sessions",
    description: "Games running right now. Refreshes every 10 seconds.",
    group: "platform",
    implemented: true,
    icon: Radio,
  },
  analytics: {
    key: "analytics",
    label: "Analytics",
    description: "Usage trends for a chosen period, plus all-time insights.",
    group: "platform",
    implemented: true,
    icon: BarChart3,
  },
  "featured-quizzes": {
    key: "featured-quizzes",
    label: "Featured Quizzes",
    description: "Publish, feature and curate the Arena catalogue.",
    group: "operations",
    implemented: true,
    icon: Trophy,
  },
  spotlight: {
    key: "spotlight",
    label: "Spotlight Analytics",
    description: "Fan challenges, question performance and sharing activity.",
    group: "operations",
    implemented: true,
    icon: BarChart3,
  },
  "arena-stats": {
    key: "arena-stats",
    label: "Arena Stats",
    description: "Solo Arena runs, guests included: volume, quizzes and hardest questions.",
    group: "operations",
    implemented: true,
    icon: Gamepad2,
  },
  email: {
    key: "email",
    label: "Email",
    description: "Announcement campaigns to opted-in users.",
    group: "operations",
    implemented: true,
    icon: Mail,
  },
  ai: {
    key: "ai",
    label: "AI Usage",
    description: "Generation volume, cost breakdown and the emergency kill switch.",
    group: "operations",
    implemented: true,
    icon: Brain,
  },
  "ai-lab": {
    key: "ai-lab",
    label: "AI Lab",
    description: "Compare Bedrock models and track experiment spend.",
    group: "operations",
    implemented: true,
    icon: FlaskConical,
  },
  health: {
    key: "health",
    label: "System Health",
    description: "Stuck, frozen and slow games detected from live data.",
    group: "operations",
    implemented: true,
    icon: Activity,
  },
  audit: {
    key: "audit",
    label: "Audit Log",
    description: "Privileged administrative action trail.",
    group: "operations",
    implemented: true,
    icon: FileText,
  },
};

export const PLATFORM_SECTIONS: SectionKey[] = ["overview", "users", "live", "analytics"];

export const OPERATIONS_SECTIONS: SectionKey[] = [
  "featured-quizzes",
  "arena-stats",
  "spotlight",
  "email",
  "ai",
  "ai-lab",
  "health",
  "audit",
];

export function isSectionKey(value: unknown): value is SectionKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SECTIONS, value);
}

export function sectionByKey(key: string): SectionDef | undefined {
  return isSectionKey(key) ? SECTIONS[key] : undefined;
}

/** Search params accepted by the /admin route. */
export type AdminSearch = {
  section?: SectionKey;
  /** Campaign id, only meaningful when section === "email". */
  campaign?: string;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Parses untrusted URL search params. Unknown or unimplemented sections fall
 * back to the overview; a campaign id is kept only on the email section.
 */
export function parseAdminSearch(raw: Record<string, unknown>): AdminSearch {
  const section =
    isSectionKey(raw.section) && SECTIONS[raw.section].implemented ? raw.section : undefined;
  const campaign =
    section === "email" && typeof raw.campaign === "string" && UUID_RE.test(raw.campaign)
      ? raw.campaign
      : undefined;
  return {
    ...(section && section !== "overview" ? { section } : {}),
    ...(campaign ? { campaign } : {}),
  };
}

/** Builds the search object for linking to a section (overview keeps a clean URL). */
export function sectionSearch(key: SectionKey): AdminSearch {
  return key === "overview" ? {} : { section: key };
}
