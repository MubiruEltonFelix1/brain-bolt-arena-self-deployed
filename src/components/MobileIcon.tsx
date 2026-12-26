import {
  Link,
  CircleHelp,
  Brain,
  Flame,
  Zap,
  PartyPopper,
  Eye,
  Hand,
  Trophy,
  Medal,
  Headphones,
  Moon,
  Sun,
  Smartphone,
  Image,
  MapPin,
  Target,
  Scale,
  Puzzle,
  Keyboard,
  MessageCircle,
  Shuffle,
  Star,
  Pause,
  Plus,
  SkipForward,
  PenLine,
  Map,
  type LucideIcon,
} from "lucide-react";

const icons: Record<string, LucideIcon> = {
  "🔗": Link,
  "❓": CircleHelp,
  "🔥": Flame,
  "⚡": Zap,
  "👏": Hand,
  "🧠": Brain,
  "🎉": PartyPopper,
  "👀": Eye,
  "🏆": Trophy,
  "🥇": Medal,
  "🥈": Medal,
  "🥉": Medal,
  "🎧": Headphones,
  "🌙": Moon,
  "☀️": Sun,
  "📱": Smartphone,
  "🖼️": Image,
  "📍": MapPin,
  "🎯": Target,
  "⚖️": Scale,
  "🧩": Puzzle,
  "⌨️": Keyboard,
  "💬": MessageCircle,
  "🔀": Shuffle,
  "⭐": Star,
  "⏸": Pause,
  "➕": Plus,
  "⏭": SkipForward,
  "✍️": PenLine,
  "🗺️": Map,
};

// Keep desktop artwork and lobby reaction IDs unchanged.
export function MobileIcon({ symbol }: { symbol: string }) {
  const Icon = icons[symbol];
  if (!Icon) return <>{symbol}</>;
  return (
    <>
      <span className="hidden md:inline">{symbol}</span>
      <Icon aria-hidden className="inline-block align-middle md:hidden" size="1em" />
    </>
  );
}
