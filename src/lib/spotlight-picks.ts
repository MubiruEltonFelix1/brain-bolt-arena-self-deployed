// Editorial placements are independent of the rolling 14-day Arena rankings.
export const premierFeature = {
  id: "premier-league",
  title: "Premier League 2026: Were you watching?",
  arena_category: "Sports",
  difficulty: "Timed challenge",
  question_count: 15,
} as const;
export const spotlightPicks = [
  {
    to: "/baraka",
    title: "How well do you know Joshua Baraka?",
    category: "Music",
    image: "/share/baraka-v1.jpg",
  },
  { to: "/premier-league", title: premierFeature.title, category: "Sports", image: "/premier.jpg" },
  {
    to: "/rewind",
    title: "2026 Rewind: Were you even online?",
    category: "Year in review",
    image: "/arena/editorial/rewind.webp",
  },
] as const;
