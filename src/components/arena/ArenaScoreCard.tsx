import { QRCodeSVG } from "qrcode.react";
import { crewImage } from "@/lib/crew";
import type { ShareResultData } from "@/components/ShareResultCard";

export function ArenaScoreCard({
  data,
  innerRef,
  accuracy,
}: {
  data: ShareResultData;
  innerRef: React.MutableRefObject<HTMLDivElement | null>;
  accuracy: number;
}) {
  const CARD_W = 1080,
    CARD_H = 1350;
  if (!data.arena) return null;
  return (
    <div
      ref={innerRef}
      style={{
        width: CARD_W,
        height: CARD_H,
        position: "relative",
        overflow: "hidden",
        padding: 72,
        background:
          "radial-gradient(ellipse at 85% 32%, #12687a, transparent 48%),linear-gradient(135deg,#141342,#050920 68%)",
        color: "white",
        fontFamily: "Arial, sans-serif",
        fontWeight: 700,
        lineHeight: 1.05,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 34,
          letterSpacing: 5,
        }}
      >
        <span
          style={{
            color: "#cbff00",
            fontSize: 62,
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
          }}
        >
          BRAINBOLT
        </span>
        ARENA / SOLO
      </div>
      <div
        style={{
          marginTop: 70,
          fontSize: data.quizTitle.length > 34 ? 53 : 76,
          height: 180,
          overflow: "hidden",
          overflowWrap: "anywhere",
        }}
      >
        {data.quizTitle}
      </div>
      <div
        style={{
          height: 395,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            style={{
              fontSize: 42,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.nickname}
          </div>
          <div
            style={{
              fontFamily: "var(--font-display)",
              fontStyle: "italic",
              fontSize: (data.score ?? 0) >= 100000 ? 118 : 156,
              color: "#cbff00",
              margin: "26px 0",
            }}
          >
            {data.score?.toLocaleString() ?? "—"}
          </div>
          <div style={{ letterSpacing: 8, fontSize: 30 }}>POINTS</div>
        </div>
        <img
          alt=""
          width={395}
          height={395}
          src={crewImage(data.arena.avatar) ?? crewImage("crew1-000")!}
        />
      </div>
      <div style={{ fontSize: 40, margin: "18px 0 40px", color: "#6cf7ff" }}>
        {data.arena.comparison?.startsWith("You beat")
          ? data.arena.comparison.replace("You beat", "I beat")
          : "Think you can beat my score?"}
      </div>
      <div
        style={{
          background: "#ffffff10",
          borderRadius: 36,
          display: "flex",
          padding: "35px 0",
          justifyContent: "space-around",
          textAlign: "center",
        }}
      >
        {[
          [data.correct + "/" + data.totalQuestions, "RIGHT"],
          [data.totalQuestions ? accuracy + "%" : "—", "ACCURACY"],
          [data.longestStreak, "BEST STREAK"],
        ].map(([v, k]) => (
          <div key={k} style={{ fontSize: 60 }}>
            {v}
            <div style={{ fontSize: 24, letterSpacing: 3, marginTop: 12 }}>{k}</div>
          </div>
        ))}
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 45,
        }}
      >
        <div>
          <div style={{ fontSize: 56, fontStyle: "italic", color: "#cbff00" }}>YOUR TURN</div>
          <div style={{ fontSize: 32, marginTop: 14 }}>Scan to play this quiz</div>
        </div>
        <QRCodeSVG value={data.arena.url} size={178} marginSize={4} />
      </div>
    </div>
  );
}
