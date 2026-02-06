import type { ConventionWithDetails, SessionWithPapers, Room } from "@shared/schema";
import { formatTime12Hour } from "@/lib/schedule-utils";

interface ScheduleExportData {
  convention: ConventionWithDetails;
  sessions: SessionWithPapers[];
  rooms: Room[];
}

export function exportScheduleCsv({ convention, sessions, rooms }: ScheduleExportData): void {
  const roomMap = new Map(rooms.map(r => [r.id, r]));
  
  const scheduledSessions = sessions
    .filter(s => s.day != null && s.startTime && s.endTime)
    .sort((a, b) => {
      if (a.day !== b.day) return (a.day || 0) - (b.day || 0);
      return (a.startTime || "").localeCompare(b.startTime || "");
    });

  const headers = [
    "Day",
    "Start Time",
    "End Time",
    "Session Title",
    "Session Type",
    "Room",
    "Building",
    "Papers Count",
    "Paper Titles"
  ];

  const rows = scheduledSessions.map(session => {
    const room = session.roomId ? roomMap.get(session.roomId) : null;
    const paperTitles = session.papers?.map(p => p.title).join("; ") || "";
    
    return [
      `Day ${session.day}`,
      formatTime12Hour(session.startTime || ""),
      formatTime12Hour(session.endTime || ""),
      session.title,
      session.type.charAt(0).toUpperCase() + session.type.slice(1),
      room?.name || "Unassigned",
      room?.building || "",
      String(session.papers?.length || 0),
      paperTitles
    ];
  });

  const csvContent = [
    headers.join(","),
    ...rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${convention.name.replace(/[^a-zA-Z0-9]/g, "_")}_schedule.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportDetailedScheduleCsv({ convention, sessions, rooms }: ScheduleExportData): void {
  const roomMap = new Map(rooms.map(r => [r.id, r]));
  
  const allPaperRows: string[][] = [];
  
  const scheduledSessions = sessions
    .filter(s => s.day != null && s.startTime && s.endTime)
    .sort((a, b) => {
      if (a.day !== b.day) return (a.day || 0) - (b.day || 0);
      return (a.startTime || "").localeCompare(b.startTime || "");
    });

  const headers = [
    "Day",
    "Start Time",
    "End Time",
    "Session Title",
    "Session Type",
    "Room",
    "Building",
    "Paper Title",
    "Paper Authors",
    "Paper Duration (min)",
    "Presenter",
    "School"
  ];

  scheduledSessions.forEach(session => {
    const room = session.roomId ? roomMap.get(session.roomId) : null;
    
    if (!session.papers || session.papers.length === 0) {
      allPaperRows.push([
        `Day ${session.day}`,
        formatTime12Hour(session.startTime || ""),
        formatTime12Hour(session.endTime || ""),
        session.title,
        session.type.charAt(0).toUpperCase() + session.type.slice(1),
        room?.name || "Unassigned",
        room?.building || "",
        "",
        "",
        "",
        "",
        ""
      ]);
    } else {
      session.papers.forEach(paper => {
        allPaperRows.push([
          `Day ${session.day}`,
          formatTime12Hour(session.startTime || ""),
          formatTime12Hour(session.endTime || ""),
          session.title,
          session.type.charAt(0).toUpperCase() + session.type.slice(1),
          room?.name || "Unassigned",
          room?.building || "",
          paper.title,
          paper.authors || "",
          String(paper.duration || ""),
          paper.presenter || "",
          paper.school || ""
        ]);
      });
    }
  });

  const csvContent = [
    headers.join(","),
    ...allPaperRows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `${convention.name.replace(/[^a-zA-Z0-9]/g, "_")}_detailed_schedule.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
