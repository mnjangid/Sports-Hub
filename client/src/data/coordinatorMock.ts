export type CoordinatorMatchStatus = "SCHEDULED" | "LIVE" | "COMPLETED";

export interface MockTournament {
  id: string;
  name: string;
  sport: "Cricket";
  format: string;
}

export interface MockPlayerMember {
  id: string;
  fullName: string;
  rollNumber: string;
  department: string;
  teamRole: "CAPTAIN" | "VICE_CAPTAIN" | "MEMBER";
}

export interface MockTeam {
  id: string;
  name: string;
  shortCode: string;
  tournamentId: string;
  tournamentName: string;
  members: MockPlayerMember[];
}

export interface MockCricketMatch {
  id: string;
  tournamentId: string;
  tournamentName: string;
  teamAId: string;
  teamAName: string;
  teamBId: string;
  teamBName: string;
  scheduledDate: string;
  scheduledTime: string;
  venue: string;
  overs: number;
  status: CoordinatorMatchStatus;
  scoreSummary?: {
    battingTeamName: string;
    bowlingTeamName: string;
    runs: number;
    wickets: number;
    overs: string;
    target?: number;
  };
  resultDescription?: string;
}

export interface MockSearchUser {
  id: string;
  fullName: string;
  email: string;
  rollNumber: string;
  department: string;
  academicYear: string;
}

export interface MockActivityItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
}

export const MOCK_TOURNAMENTS: MockTournament[] = [
  {
    id: "tourn-1",
    name: "Inter-Department Cricket Championship",
    sport: "Cricket",
    format: "League & Knockout",
  },
  {
    id: "tourn-2",
    name: "Spring T20 Varsity Cup",
    sport: "Cricket",
    format: "Group Stage",
  },
];

export const MOCK_TEAMS: MockTeam[] = [
  {
    id: "team-cse",
    name: "CSE Alpha",
    shortCode: "CSE",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    members: [
      { id: "u-1", fullName: "Aarav Sharma", rollNumber: "CSE-014", department: "CSE", teamRole: "CAPTAIN" },
      { id: "u-2", fullName: "Rohan Verma", rollNumber: "CSE-029", department: "CSE", teamRole: "VICE_CAPTAIN" },
      { id: "u-3", fullName: "Kabir Mehta", rollNumber: "CSE-041", department: "CSE", teamRole: "MEMBER" },
      { id: "u-4", fullName: "Aditya Joshi", rollNumber: "CSE-052", department: "CSE", teamRole: "MEMBER" },
    ],
  },
  {
    id: "team-ece",
    name: "ECE Strikers",
    shortCode: "ECE",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    members: [
      { id: "u-5", fullName: "Vikram Rathore", rollNumber: "ECE-008", department: "ECE", teamRole: "CAPTAIN" },
      { id: "u-6", fullName: "Nikhil Patel", rollNumber: "ECE-019", department: "ECE", teamRole: "MEMBER" },
      { id: "u-7", fullName: "Siddharth Nair", rollNumber: "ECE-033", department: "ECE", teamRole: "MEMBER" },
    ],
  },
  {
    id: "team-mech",
    name: "MECH Titans",
    shortCode: "MEC",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    members: [
      { id: "u-8", fullName: "Devansh Singh", rollNumber: "MEC-011", department: "Mechanical", teamRole: "CAPTAIN" },
      { id: "u-9", fullName: "Harshvardhan Rao", rollNumber: "MEC-025", department: "Mechanical", teamRole: "MEMBER" },
    ],
  },
  {
    id: "team-it",
    name: "IT Mavericks",
    shortCode: "IT",
    tournamentId: "tourn-2",
    tournamentName: "Spring T20 Varsity Cup",
    members: [
      { id: "u-10", fullName: "Pranav Kulkarni", rollNumber: "IT-004", department: "IT", teamRole: "CAPTAIN" },
      { id: "u-11", fullName: "Yash Agarwal", rollNumber: "IT-017", department: "IT", teamRole: "MEMBER" },
    ],
  },
];

export const MOCK_MATCHES: MockCricketMatch[] = [
  {
    id: "match-1",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    teamAId: "team-cse",
    teamAName: "CSE Alpha",
    teamBId: "team-ece",
    teamBName: "ECE Strikers",
    scheduledDate: "2026-12-28",
    scheduledTime: "10:00",
    venue: "Main University Oval",
    overs: 20,
    status: "LIVE",
    scoreSummary: {
      battingTeamName: "CSE Alpha",
      bowlingTeamName: "ECE Strikers",
      runs: 142,
      wickets: 4,
      overs: "17.2",
      target: 169,
    },
  },
  {
    id: "match-2",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    teamAId: "team-mech",
    teamAName: "MECH Titans",
    teamBId: "team-cse",
    teamBName: "CSE Alpha",
    scheduledDate: "2026-12-29",
    scheduledTime: "14:30",
    venue: "North Campus Ground",
    overs: 20,
    status: "SCHEDULED",
  },
  {
    id: "match-3",
    tournamentId: "tourn-2",
    tournamentName: "Spring T20 Varsity Cup",
    teamAId: "team-it",
    teamAName: "IT Mavericks",
    teamBId: "team-ece",
    teamBName: "ECE Strikers",
    scheduledDate: "2026-12-30",
    scheduledTime: "09:30",
    venue: "Main University Oval",
    overs: 20,
    status: "SCHEDULED",
  },
  {
    id: "match-4",
    tournamentId: "tourn-1",
    tournamentName: "Inter-Department Cricket Championship",
    teamAId: "team-ece",
    teamAName: "ECE Strikers",
    teamBId: "team-mech",
    teamBName: "MECH Titans",
    scheduledDate: "2026-12-24",
    scheduledTime: "10:00",
    venue: "Main University Oval",
    overs: 20,
    status: "COMPLETED",
    resultDescription: "ECE Strikers won by 18 runs",
  },
];

export const MOCK_SEARCH_USERS: MockSearchUser[] = [
  {
    id: "cand-1",
    fullName: "Arjun Malhotra",
    email: "arjun.m@university.edu",
    rollNumber: "CSE-063",
    department: "CSE",
    academicYear: "3rd Year",
  },
  {
    id: "cand-2",
    fullName: "Ishaan Bansal",
    email: "ishaan.b@university.edu",
    rollNumber: "ECE-044",
    department: "ECE",
    academicYear: "2nd Year",
  },
  {
    id: "cand-3",
    fullName: "Kunal Deshmukh",
    email: "kunal.d@university.edu",
    rollNumber: "MEC-031",
    department: "Mechanical",
    academicYear: "4th Year",
  },
  {
    id: "cand-4",
    fullName: "Samarth Tiwari",
    email: "samarth.t@university.edu",
    rollNumber: "IT-028",
    department: "IT",
    academicYear: "1st Year",
  },
  {
    id: "cand-5",
    fullName: "Tanmay Saxena",
    email: "tanmay.s@university.edu",
    rollNumber: "CSE-077",
    department: "CSE",
    academicYear: "2nd Year",
  },
];

export const MOCK_RECENT_ACTIVITY: MockActivityItem[] = [
  {
    id: "act-1",
    title: "Live match updated",
    detail: "CSE Alpha vs ECE Strikers reached 142/4 (17.2 overs).",
    timeAgo: "4 mins ago",
  },
  {
    id: "act-2",
    title: "Match scheduled",
    detail: "MECH Titans vs CSE Alpha set for 29 Dec at North Campus Ground.",
    timeAgo: "2 hours ago",
  },
  {
    id: "act-3",
    title: "Roster updated",
    detail: "Aditya Joshi added to CSE Alpha squad.",
    timeAgo: "Yesterday",
  },
];
