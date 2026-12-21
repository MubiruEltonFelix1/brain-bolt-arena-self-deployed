// Which single registration action a viewer sees on a league page.
//
// Mirrors the rules enforced by public.register_for_league, so the button
// shown is the one the server will accept. Pure: no I/O, no React.

export type RegistrationStatus = "active" | "withdrawn" | "removed";

export type RegistrationViewer = {
  signedIn: boolean;
  isOwner: boolean;
  status: RegistrationStatus | null;
  /** Effective status is registration_open/active and the league is not archived. */
  registrationOpen: boolean;
  /** Private league and the viewer is not holding its code. */
  requiresCode: boolean;
};

export type RegistrationAction =
  /** Hosts manage the league instead of registering. */
  | "owner"
  /** Registered: show the confirmation and a quiet Withdraw. */
  | "registered"
  /** The host removed this player; only the host can reinstate. */
  | "removed"
  /** The season is not taking players. */
  | "closed"
  /** Guests must sign in before registering. */
  | "sign-in"
  /** Private league reached without its code. */
  | "code-required"
  | "register";

export function registrationAction(viewer: RegistrationViewer): RegistrationAction {
  if (viewer.isOwner) return "owner";
  if (viewer.status === "active") return "registered";
  if (viewer.status === "removed") return "removed";
  if (!viewer.registrationOpen) return "closed";
  if (!viewer.signedIn) return "sign-in";
  if (viewer.requiresCode) return "code-required";
  return "register";
}
