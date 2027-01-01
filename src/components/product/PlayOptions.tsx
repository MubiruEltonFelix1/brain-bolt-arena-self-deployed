import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ChevronDown,
  Compass,
  Dumbbell,
  Trophy,
  Radio,
  ScanLine,
  Smartphone,
  Zap,
} from "lucide-react";
import { useHostStatus } from "@/hooks/use-host-status";
import "./play-options.css";

const modes = [
  {
    to: "/arena",
    title: "Arena",
    line: "Play solo and beat your best score.",
    art: "124",
    icon: Compass,
  },
  {
    to: "/training",
    title: "Training",
    line: "Practice all 10 question types.",
    art: "000",
    icon: Dumbbell,
  },
  {
    to: "/leagues",
    title: "Leagues",
    line: "Compete every matchday and climb the table.",
    art: "553",
    icon: Trophy,
  },
] as const;

export function PlayOptions({ signedIn, onSignIn }: { signedIn: boolean; onSignIn: () => void }) {
  const { loading, canHost, roleError } = useHostStatus();
  const restricted = signedIn && !loading && !roleError && !canHost;
  return (
    <div className="play-options">
      <section aria-labelledby="more-ways">
        <h2 id="more-ways">More ways to play</h2>
        <ul className="play-paths">
          {modes.map(({ to, title, line, art, icon: Icon }) => (
            <li key={to}>
              <Link to={to} className="play-path">
                <Icon aria-hidden size={23} />
                <img
                  loading="lazy"
                  src={"/crew/" + art + ".webp"}
                  width="168"
                  height="168"
                  alt=""
                />
                <span>
                  <strong>{title}</strong>
                  <span>{line}</span>
                </span>
                <ArrowUpRight className="path-arrow" aria-hidden size={22} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <details className="play-help">
        <summary>
          <ScanLine size={21} aria-hidden />
          How do I join a live game?
          <ChevronDown size={18} aria-hidden />
        </summary>
        <ol>
          <li>
            <Radio aria-hidden />
            Get the six-digit PIN from your host.
          </li>
          <li>
            <Smartphone aria-hidden />
            Enter the PIN or scan the QR code, then choose a nickname.
          </li>
          <li>
            <Zap aria-hidden />
            When the host starts, answer on your device before time runs out.
          </li>
        </ol>
        <button
          onClick={() => {
            const input = document.getElementById("game-pin");
            input?.focus({ preventScroll: true });
            input?.scrollIntoView({ block: "center" });
          }}
        >
          Enter game PIN ↑
        </button>
      </details>
      <section className="play-host" aria-labelledby="host-your-own">
        <h2 id="host-your-own">Host your own game</h2>
        <p>
          Bring a quiz from your library or let Bolt AI turn a topic or document into questions.
        </p>
        <div>
          {restricted ? (
            <Link className="play-primary" to="/request-hosting">
              Request hosting access
            </Link>
          ) : signedIn ? (
            <Link className="play-primary" to="/hosting">
              <Radio size={18} />
              Host a game
            </Link>
          ) : (
            <button className="play-primary" onClick={onSignIn}>
              <Radio size={18} />
              Sign in to host
            </button>
          )}
          {signedIn ? (
            <Link to="/dashboard">My quizzes →</Link>
          ) : (
            <Link to="/hosting" search={{ panel: "guide" }}>
              Try a rehearsal →
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
