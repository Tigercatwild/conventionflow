export interface ConventionTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  config: {
    days: number;
    concurrentSessions: number;
    roomCapacity: number;
  };
}

export const conventionTemplates: ConventionTemplate[] = [
  {
    id: "blank",
    name: "Blank Convention",
    description: "Start from scratch with default settings",
    icon: "FileText",
    config: {
      days: 3,
      concurrentSessions: 4,
      roomCapacity: 100,
    },
  },
  {
    id: "academic-conference",
    name: "Academic Conference",
    description: "Multi-day conference with concurrent paper sessions, keynotes, and workshops",
    icon: "GraduationCap",
    config: {
      days: 3,
      concurrentSessions: 6,
      roomCapacity: 150,
    },
  },
  {
    id: "workshop-series",
    name: "Workshop Series",
    description: "Intensive workshop-focused event with hands-on sessions",
    icon: "Presentation",
    config: {
      days: 2,
      concurrentSessions: 3,
      roomCapacity: 50,
    },
  },
  {
    id: "symposium",
    name: "Multi-Track Symposium",
    description: "Large symposium with many parallel tracks and poster sessions",
    icon: "Users",
    config: {
      days: 4,
      concurrentSessions: 8,
      roomCapacity: 200,
    },
  },
  {
    id: "single-track",
    name: "Single Track Conference",
    description: "Focused conference with one session at a time",
    icon: "ArrowRight",
    config: {
      days: 2,
      concurrentSessions: 1,
      roomCapacity: 300,
    },
  },
];

export function getTemplate(id: string): ConventionTemplate | undefined {
  return conventionTemplates.find((t) => t.id === id);
}
