import jsPDF from "jspdf";
import { PDF_THEME, addTitle, addText, addFooter } from "./pdf-theme";
import type { ConventionWithDetails, SessionWithPapers, Room } from "@shared/schema";
import { deriveTimeBlocks, minutesToTimeString, type DaySchedule } from "../schedule-utils";

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Oral",
  poster: "Poster",
  workshop: "Workshop",
  keynote: "Keynote",
  ceremony: "Conference Event",
  plenary: "Panel",
  roundtable: "Panel",
};

interface DetailedScheduleExportData {
  convention: ConventionWithDetails;
  sessions: SessionWithPapers[];
  rooms: Room[];
}

function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'pm' : 'am';
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  const displayMinutes = minutes > 0 ? `:${minutes.toString().padStart(2, '0')}` : '';
  return `${displayHours}${displayMinutes}${period}`;
}

export function exportDetailedSchedulePdf(data: DetailedScheduleExportData) {
  const { convention, sessions, rooms } = data;
  const doc = new jsPDF();
  
  // Create room lookup map
  const roomMap = rooms.reduce((acc, room) => {
    acc[room.id] = room.name;
    return acc;
  }, {} as Record<string, string>);

  let yPosition = PDF_THEME.spacing.margin;

  // Title
  yPosition = addTitle(doc, `${convention.name} - Schedule`, yPosition);
  yPosition += 5;

  // Derive time-based schedule
  const daySchedules: DaySchedule[] = deriveTimeBlocks(sessions);

  // Process each day chronologically
  daySchedules.forEach((daySchedule, dayIndex) => {
    // Add day heading
    if (dayIndex > 0) {
      doc.addPage();
      yPosition = PDF_THEME.spacing.margin;
    }
    
    doc.setFontSize(PDF_THEME.fonts.heading);
    doc.setTextColor(...PDF_THEME.colors.primary);
    doc.text(`Day ${daySchedule.day}`, PDF_THEME.spacing.margin, yPosition);
    yPosition += 10;

    // Process each time block
    daySchedule.blocks.forEach((block) => {
      // Sort sessions alphabetically by title within each block
      const sortedSessions = [...block.sessions].sort((a, b) => 
        a.title.localeCompare(b.title)
      );

      sortedSessions.forEach((session) => {
        // Check if we need a new page
        if (yPosition > 250) {
          doc.addPage();
          yPosition = PDF_THEME.spacing.margin;
        }

        // Time and session type
        doc.setFontSize(PDF_THEME.fonts.body);
        doc.setTextColor(...PDF_THEME.colors.text);
        const sessionType = SESSION_TYPE_LABELS[session.type] || session.type;
        const timeStr = formatTime(session.startTime!);
        doc.setFont("helvetica", "bold");
        doc.text(timeStr, PDF_THEME.spacing.margin, yPosition);
        yPosition += 6;

        // Session code and title
        doc.setFont("helvetica", "bold");
        const titlePrefix = session.code ? `${session.code}—` : "";
        const fullTitle = `${titlePrefix}${session.title}`;
        const titleLines = doc.splitTextToSize(fullTitle, 170);
        titleLines.forEach((line: string) => {
          doc.text(line, PDF_THEME.spacing.margin, yPosition);
          yPosition += 5;
        });

        // Venue
        if (session.roomId) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(PDF_THEME.fonts.small);
          const roomName = roomMap[session.roomId] || session.roomId;
          doc.text(`Venue - ${roomName}`, PDF_THEME.spacing.margin, yPosition);
          yPosition += 4;
        }

        // Organized by
        if (session.chair) {
          doc.setFont("helvetica", "normal");
          doc.setFontSize(PDF_THEME.fonts.small);
          doc.text(`Organised by: ${session.chair}`, PDF_THEME.spacing.margin, yPosition);
          yPosition += 4;
        }

        // Papers/presentations
        if (session.papers && session.papers.length > 0) {
          yPosition += 2;
          session.papers.forEach((paper) => {
            // Check if we need a new page for papers
            if (yPosition > 270) {
              doc.addPage();
              yPosition = PDF_THEME.spacing.margin;
            }

            doc.setFont("helvetica", "normal");
            doc.setFontSize(PDF_THEME.fonts.small);
            
            // Paper title
            const paperTitleLines = doc.splitTextToSize(paper.title, 165);
            paperTitleLines.forEach((line: string) => {
              doc.text(line, PDF_THEME.spacing.margin, yPosition);
              yPosition += 4;
            });

            // Author and affiliation
            const authorInfo = paper.school 
              ? `» ${paper.author} (${paper.school})`
              : `» ${paper.author}`;
            const authorLines = doc.splitTextToSize(authorInfo, 165);
            authorLines.forEach((line: string) => {
              doc.text(line, PDF_THEME.spacing.margin, yPosition);
              yPosition += 4;
            });

            yPosition += 1;
          });
        }

        yPosition += 8; // Space between sessions
      });
    });
  });

  // Save PDF
  doc.save(`${convention.name.replace(/[^a-zA-Z0-9]/g, '_')}_Detailed_Programme.pdf`);
}
