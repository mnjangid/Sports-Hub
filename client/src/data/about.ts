export interface FaqItem {
  question: string;
  answer: string;
}

export const aboutProblems = [
  {
    title: "Scores live in WhatsApp forwards",
    text: "A four is hit at the ground, and the rest of the campus hears about it through a forwarded message — late, incomplete, and impossible to verify.",
  },
  {
    title: "Paper scorebooks disappear",
    text: "The fest ends, the register is lost, and with it every innings, every wicket and every player's record. Nothing survives to next season.",
  },
  {
    title: "Fixtures are scattered everywhere",
    text: "Schedules sit in spreadsheets, announcements in group chats, results in someone's memory. Students never know where to look.",
  },
  {
    title: "Players have no record",
    text: "A student can play four years of university sport and graduate with nothing to show for it — no stats, no history, no proof.",
  },
];

export const aboutRoles = [
  {
    title: "Viewer",
    text: "Live scores and fixtures, open to everyone. No login needed to follow a match.",
  },
  {
    title: "Player",
    text: "One profile across every tournament. Every match you play becomes part of your record.",
  },
  {
    title: "Coordinator",
    text: "Runs one sport end to end — creates matches and scores ball by ball from the ground.",
  },
  {
    title: "Admin",
    text: "Manages the university, its sports and who coordinates them.",
  },
];

export const aboutFaqs: FaqItem[] = [
  {
    question: "What is SportsHub?",
    answer:
      "SportsHub is a platform for university sport — tournaments, teams, fixtures and live ball-by-ball scoring in one place, instead of WhatsApp forwards, spreadsheets and paper scorebooks.",
  },
  {
    question: "Do I need an account to see live scores?",
    answer:
      "No. Live scores and fixtures are public. An account is only needed if you play, coordinate a sport, or manage your university.",
  },
  {
    question: "How does live scoring work?",
    answer:
      "The coordinator of a sport scores each ball from the ground. The moment a ball is saved, every viewer watching that match sees the updated score instantly — no refresh needed.",
  },
  {
    question: "Who can create matches?",
    answer:
      "Only the coordinator assigned to that sport. One sport has one coordinator, so matches are always created and scored by the person responsible for that sport.",
  },
  {
    question: "Which sports are supported?",
    answer:
      "Cricket is live first, with full ball-by-ball scoring. The platform is built for every campus sport, and football, basketball, kabaddi and others follow on the same system.",
  },
  {
    question: "What happens to match records after a tournament ends?",
    answer:
      "They stay. Every innings and result is stored permanently, so players keep a real record of their university sporting career instead of losing it with the scorebook.",
  },
];