export const poster = "/baraka.png";
export const feature = {
  id: "baraka",
  title: "How well do you know Joshua Baraka?",
  arena_category: "Music",
  difficulty: "Fan challenge",
  question_count: 15,
};
export const rounds = ["Soundcheck", "First steps", "Roll call", "On the road", "The encore"];
export const sources = [
  [
    "MTN Pulse",
    "https://pulse.mtn.co.ug/pulse-feature-rising-star-joshua-baraka-opens-up-music-studies-family-and-more/",
  ],
  [
    "Rolling Stone Africa",
    "https://rollingstoneafrica.com/music/music-features/joshua-baraka-the-pride-of-uganda/",
  ],
  [
    "OkayAfrica",
    "https://www.okayafrica.com/ugandas-soul-baring-star-joshua-baraka-is-creating-networks-for-east-african-music/198918",
  ],
  ["Biography & discography", "https://en.wikipedia.org/wiki/Joshua_Baraka"],
];
type Question = {
  prompt: string;
  options: string[];
  key: string[];
  fact: string;
  source: number;
  kind: "Pick one" | "True or false" | "Type it" | "Pick two" | "Put in order" | "Number";
};
function q(
  prompt: string,
  options: string[],
  key: string[],
  fact: string,
  source: number,
  kind: Question["kind"] = "Pick one",
): Question {
  return { prompt, options, key, fact, source, kind };
}
export const setlist = [
  q(
    "The crowd is chanting four letters. Which hit put Baraka on the map in 2023?",
    ["DALA", "NANA", "NONO", "DREAMS"],
    ["NANA"],
    "NANA took off across East Africa. The remix brought three more countries to the party.",
    1,
  ),
  q(
    "Home crowd check! Which city does Baraka call home?",
    ["Nairobi", "Lagos", "Accra", "Kampala"],
    ["Kampala"],
    "Baraka told OkayAfrica that Kampala and his travels both shaped his mixtape Recess.",
    2,
  ),
  q(
    "True or false? Baraka can play both piano and guitar.",
    ["True", "False"],
    ["True"],
    "Add drums to that list. He also writes and produces music.",
    0,
    "True or false",
  ),
  q(
    "Who led the church choir that shaped his earliest memories of music?",
    ["His mother", "His uncle", "His brother", "His father"],
    ["His mother"],
    "He credits his mum’s choir leadership for making music part of everyday life.",
    0,
  ),
  q(
    "Finish the title of his debut EP. Baby ____",
    [],
    ["Steps"],
    "Baby Steps arrived in 2021, two years before his breakout hit.",
    0,
    "Type it",
  ),
  q(
    "Which song almost felt too personal for Baraka, then did better than he expected?",
    ["Wrong Places", "Nana", "Be Me", "Dalilah"],
    ["Be Me"],
    "He described Be Me as an open letter asking the world to let him be himself.",
    0,
  ),
  q(
    "Bien is already on stage. Pick the two other guests we need for the NANA remix.",
    ["KiDi", "Joeboy", "Bensoul", "King Promise"],
    ["Joeboy", "King Promise"],
    "Joeboy represented Nigeria, King Promise brought Ghana and Bien joined from Kenya.",
    3,
    "Pick two",
  ),
  q(
    "Before the big stages, where did Baraka finish A-level?",
    ["Makerere College", "Mengo Senior School", "King’s College Budo", "Namilyango College"],
    ["Mengo Senior School"],
    "He finished primary at Kitante, went to Makerere College for O-level and then moved to Mengo.",
    0,
  ),
  q(
    "Two names on the Recess guest list. Who gets a backstage pass?",
    ["Bensoul", "Burna Boy", "KiDi", "Asake"],
    ["Bensoul", "KiDi"],
    "Recess paired Baraka with Kenya’s Bensoul and Ghana’s KiDi.",
    2,
    "Pick two",
  ),
  q(
    "Whose European shows did Baraka open?",
    ["Tems", "Rema", "Bien", "Fireboy DML"],
    ["Bien"],
    "The NANA remix connection travelled from the studio to stages across Europe.",
    1,
  ),
  q(
    "In which year did Spotify spotlight Baraka through RADAR Africa?",
    [],
    ["2024"],
    "That year also brought a deluxe edition of Growing Pains.",
    2,
    "Number",
  ),
  q(
    "Baraka was in a recording booth when he decided to focus on music. True or false?",
    ["True", "False"],
    ["False"],
    "He told OkayAfrica the turning point came on a boda boda ride home from school.",
    2,
    "True or false",
  ),
  q(
    "You’ve queued up the entire Recess mixtape. How many tracks are in the queue?",
    [],
    ["7"],
    "Seven tracks. Baraka described Recess as a bridge between Growing Pains and his next album.",
    2,
    "Number",
  ),
  q(
    "Who produced the dreamy beat behind Wrong Places?",
    ["P.Priime", "JAE5", "Sarz", "Nessim"],
    ["JAE5"],
    "The upbeat production contrasts with a story about enabling drug use in a relationship.",
    1,
  ),
  q(
    "Last track! Tap these releases from earliest to latest.",
    ["Recess", "Wrong Places", "Baby Steps", "NANA"],
    ["Baby Steps", "NANA", "Recess", "Wrong Places"],
    "From the 2021 debut EP to the 2023 breakout, then December 2024’s mixtape and a 2025 single.",
    3,
    "Put in order",
  ),
];
export function correct(q: Question, picks: string[]) {
  const norm = (s: string) => s.trim().toLowerCase();
  return (
    picks.length === q.key.length &&
    q.key.every((k, i) => (q.kind === "Pick two" ? picks.includes(k) : norm(picks[i]) === norm(k)))
  );
}
export function title(n: number) {
  return n === 15
    ? "Baraka Royalty"
    : n >= 14
      ? "Baraka Superfan"
      : n >= 12
        ? "Certified Baraka Fan"
        : n >= 9
          ? "Playlist Regular"
          : n >= 6
            ? "Casual Listener"
            : "New to Baraka";
}
