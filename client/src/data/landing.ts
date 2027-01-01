export const heroSlides = [
  "/images/hero-football.webp",
  "/images/hero-4-kabaddi.webp",
  "/images/hero-cricket.webp",
  "/images/hero-3-basketball.webp",
  "/images/hero-5-training.webp",
  "/images/hero-2-football.webp",
];

export const collageImages = [
  "/images/hero-cricket.webp", "/images/hero-football.webp",
  "/images/hero-basketball.webp", "/images/hero-kabaddi.webp",
  "/images/collage-volleyball.webp", "/images/collage-athletics.webp",
  "/images/collage-badminton.webp", "/images/collage-trophy.webp",
  "/images/collage-crowd.webp", "/images/collage-ball.webp",
];

export const roles = [
  { name: "Viewer", desc: "Live scores & fixtures — no login needed.", img: "/images/role-viewer.webp" },
  { name: "Player", desc: "One profile. Every match, recorded forever.", img: "/images/role-player.webp" },
  { name: "Coordinator", desc: "Score ball by ball, run your sport.", img: "/images/role-coordinator.webp" },
  { name: "Admin", desc: "Tournaments, roles & the whole university.", img: "/images/role-admin.webp" },
];

export const andBoxes = [
  { title: "Live moment", text: "Scored at the ground. Live everywhere, same moment." },
  { title: "1 home", text: "Fixtures, results, teams. One link, not five chats." },
  { title: "4 roles", text: "Viewer, player, coordinator, admin — each their own space." },
  { title: "Every sport", text: "Cricket first. Every sport after, same home." },
];

export const howSteps = [
  { no: "01 · CREATE", title: "Set up the tournament.",
    text: "Admin creates the tournament, adds the sport, and assigns coordinators. Five minutes, no spreadsheets.",
    panel: [["Inter-Department Cricket", "New"], ["Sport", "Cricket · T20"], ["Format", "League + knockout"], ["Coordinators", "4 assigned"]] },
  { no: "02 · TEAMS", title: "Teams and players join.",
    text: "Captains register their squads. Every player gets one profile that follows them across seasons.",
    panel: [["CSE XI", "15 players"], ["Captain", "Registered"], ["Player profiles", "One per student"], ["Eligibility", "Checked"]] },
  { no: "03 · LIVE", title: "Score it live, ball by ball.",
    text: "The coordinator taps runs and wickets at the ground. Everyone else watches the same moment, anywhere.",
    panel: [["CSE innings", "● LIVE"], ["Over 17.2 · last balls", "1 · 4 · 6 · 0 · W · 2"], ["Run rate", "8.19"], ["Required", "10.12"]] },
  { no: "04 · FOREVER", title: "The record stays.",
    text: "Fixtures, scorecards and player history — saved after the fest ends, ready for the next season.",
    panel: [["EE vs IT — result", "Saved"], ["Result", "EE won by 6 wkts"], ["Scorecard", "Full, ball by ball"], ["Player history", "Updated forever"]] },
] as const;
