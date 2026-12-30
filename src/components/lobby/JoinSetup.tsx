import { ArrowRight, Zap } from "lucide-react";
import type { FormEventHandler, ReactNode } from "react";
import { CrewStage } from "./CrewStage";
import { LiveCharacter } from "./LiveLobby";
import { CrewPicker } from "./CrewPicker";
import { crewNames, parseCrew } from "@/lib/crew";
import { resolveAvatar } from "@/lib/avatar";
import { formatGameCode } from "@/lib/lobby-layout";
import "./JoinSetup.css";

type Props = {
  title: string;
  code: string;
  avatar: string;
  nickname: string;
  busy: boolean;
  setAvatar: (id: string) => void;
  setNickname: (name: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  cancel: ReactNode;
  info?: ReactNode;
  banners?: ReactNode;
  children?: ReactNode;
};
export function JoinSetup({
  title,
  code,
  avatar,
  nickname,
  busy,
  setAvatar,
  setNickname,
  onSubmit,
  cancel,
  info,
  banners,
  children,
}: Props) {
  const look = parseCrew(avatar);
  const character = look ? crewNames[look[0]] : resolveAvatar(avatar).name;
  return (
    <div className="live-world join-setup">
      <header>
        <div className="d-logo">
          <i>
            <Zap fill="currentColor" />
          </i>
          BrainBolt
        </div>
        {cancel}
      </header>
      <main>
        <div className="setup-banners">{banners}</div>
        <section className="setup-scene">
          <p>
            Game PIN <strong>{formatGameCode(code)}</strong>
          </p>
          <h1>{title}</h1>
          <div className="crew-wall setup-stage">
            {look && <CrewStage />}
            <LiveCharacter player={{ id: "preview", nickname, avatarId: avatar }} animate />
          </div>
          <strong aria-live="polite">{nickname.trim() || character}</strong>
        </section>
        <form onSubmit={onSubmit}>
          <h2>Choose your player</h2>
          <label htmlFor="nickname">
            Nickname <span>{nickname.length}/16</span>
          </label>
          <input
            id="nickname"
            autoComplete="nickname"
            placeholder="Enter a nickname"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={16}
            required
            minLength={2}
          />
          <CrewPicker value={avatar} onChange={setAvatar} setup />
          {children}
          <button className="d-start" disabled={busy}>
            {busy ? "Joining…" : "Join game"}
            <ArrowRight />
          </button>
        </form>
        <div className="setup-info">{info}</div>
      </main>
    </div>
  );
}
