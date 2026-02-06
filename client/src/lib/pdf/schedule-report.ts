import jsPDF from "jspdf";
import { PDF_THEME, addTitle, addText } from "./pdf-theme";
import type { ConventionWithDetails, TimeSlotWithSessions, SessionWithPapers, Room } from "@shared/schema";

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Oral",
  poster: "Poster",
  workshop: "Workshop",
  keynote: "Keynote",
  ceremony: "Conference Event",
  plenary: "Panel",
  roundtable: "Panel",
};

interface ScheduleExportData {
  convention: ConventionWithDetails;
  timeSlots: TimeSlotWithSessions[];
  sessions: SessionWithPapers[];
  rooms?: Room[];
}

function formatTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  const period = hours >= 12 ? 'pm' : 'am';
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  const displayMinutes = minutes > 0 ? `:${minutes.toString().padStart(2, '0')}` : '';
  return `${displayHours}${displayMinutes}${period}`;
}

export function exportSchedulePdf(data: ScheduleExportData) {
  const { convention, timeSlots, rooms = [] } = data;
  
  // Create room lookup map
  const roomMap = rooms.reduce((acc, room) => {
    acc[room.id] = room.name;
    return acc;
  }, {} as Record<string, string>);
  
  const doc = new jsPDF();
  let yPosition = PDF_THEME.spacing.margin;

  // Title
  yPosition = addTitle(doc, `${convention.name} - Schedule`, yPosition);
  yPosition = addText(doc, `${convention.days} days | ${convention.concurrentSessions} concurrent tracks`, yPosition, PDF_THEME.colors.textLight);
  yPosition += 5;

  // Group time slots by day
  const groupedByDay = timeSlots.reduce((acc, slot) => {
    if (!acc[slot.day]) acc[slot.day] = [];
    acc[slot.day].push(slot);
    return acc;
  }, {} as Record<number, TimeSlotWithSessions[]>);

  const sortedDays = Object.keys(groupedByDay).map(Number).sort((a, b) => a - b);

  // Helper to add day header
  const addDayHeader = (day: number) => {
    doc.setFontSize(PDF_THEME.fonts.heading);
    doc.setTextColor(...PDF_THEME.colors.primary);
    doc.text(`Day ${day}`, PDF_THEME.spacing.margin, yPosition);
    yPosition += 10;
  };

  // Helper to add time block header
  const addTimeHeader = (startTime: string, endTime: string) => {
    doc.setFontSize(PDF_THEME.fonts.body);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...PDF_THEME.colors.text);
    const timeStr = `${formatTime(startTime)} - ${formatTime(endTime)}`;
    doc.text(timeStr, PDF_THEME.spacing.margin, yPosition);
    yPosition += 6;
  };

  // Process each day
  sortedDays.forEach((day, dayIndex) => {
    const daySlots = groupedByDay[day].sort((a, b) => a.order - b.order);

    // Add day heading
    if (dayIndex > 0) {
      doc.addPage();
      yPosition = PDF_THEME.spacing.margin;
    }
    
    addDayHeader(day);

    // Process each time block vertically
    daySlots.forEach((slot) => {
      const sessions = (slot.sessions || []) as SessionWithPapers[];
      
      // Separate non-concurrent and concurrent sessions
      const nonConcurrent = sessions.filter(s => s.isNonConcurrent);
      const concurrent = sessions.filter(s => !s.isNonConcurrent);
      
      // All sessions to display (non-concurrent first, then concurrent)
      const allSessionsInSlot = [...nonConcurrent, ...concurrent];
      
      if (allSessionsInSlot.length === 0) return;

      // Check if we need a new page before time header
      if (yPosition > 260) {
        doc.addPage();
        yPosition = PDF_THEME.spacing.margin;
        addDayHeader(day);
      }

      // Time block header
      addTimeHeader(slot.startTime, slot.endTime);
      let currentDay = day;
      let currentTimeStart = slot.startTime;
      let currentTimeEnd = slot.endTime;

      // Display each session vertically
      allSessionsInSlot.forEach((session) => {
        // Check if we need a new page for session header
        if (yPosition > 250) {
          doc.addPage();
          yPosition = PDF_THEME.spacing.margin;
          addDayHeader(currentDay);
          addTimeHeader(currentTimeStart, currentTimeEnd);
        }

        // Session type and title
        doc.setFont("helvetica", "bold");
        doc.setFontSize(PDF_THEME.fonts.body);
        const sessionType = SESSION_TYPE_LABELS[session.type] || session.type;
        const titlePrefix = session.code ? `${session.code}—` : "";
        const fullTitle = `${sessionType}: ${titlePrefix}${session.title}`;
        const titleLines = doc.splitTextToSize(fullTitle, 170);
        titleLines.forEach((line: string) => {
          doc.text(line, PDF_THEME.spacing.margin + 5, yPosition);
          yPosition += 5;
        });

        // Venue and organizer info
        doc.setFont("helvetica", "normal");
        doc.setFontSize(PDF_THEME.fonts.small);
        
        if (session.roomId) {
          const roomName = roomMap[session.roomId] || session.roomId;
          doc.text(`Venue: ${roomName}`, PDF_THEME.spacing.margin + 5, yPosition);
          yPosition += 4;
        }
        
        if (session.chair) {
          doc.text(`Organised by: ${session.chair}`, PDF_THEME.spacing.margin + 5, yPosition);
          yPosition += 4;
        }

        // Papers
        if (session.papers && session.papers.length > 0) {
          yPosition += 2;
          session.papers.forEach((paper) => {
            // Check if we need a new page for paper content
            if (yPosition > 265) {
              doc.addPage();
              yPosition = PDF_THEME.spacing.margin;
              addDayHeader(currentDay);
              addTimeHeader(currentTimeStart, currentTimeEnd);
              
              // Re-render session context
              doc.setFont("helvetica", "bold");
              doc.setFontSize(PDF_THEME.fonts.body);
              const sessionType = SESSION_TYPE_LABELS[session.type] || session.type;
              const titlePrefix = session.code ? `${session.code}—` : "";
              const contextTitle = `${sessionType}: ${titlePrefix}${session.title} (continued)`;
              const contextLines = doc.splitTextToSize(contextTitle, 170);
              contextLines.forEach((line: string) => {
                doc.text(line, PDF_THEME.spacing.margin + 5, yPosition);
                yPosition += 5;
              });
              yPosition += 2;
            }

            doc.setFont("helvetica", "normal");
            doc.setFontSize(PDF_THEME.fonts.small);
            
            // Paper title
            const paperTitleLines = doc.splitTextToSize(`• ${paper.title}`, 160);
            paperTitleLines.forEach((line: string) => {
              doc.text(line, PDF_THEME.spacing.margin + 10, yPosition);
              yPosition += 4;
            });

            // Author and affiliation
            const authorInfo = paper.school 
              ? `  ${paper.authors} (${paper.school})`
              : `  ${paper.authors}`;
            const authorLines = doc.splitTextToSize(authorInfo, 160);
            authorLines.forEach((line: string) => {
              doc.text(line, PDF_THEME.spacing.margin + 10, yPosition);
              yPosition += 4;
            });
          });
        }

        yPosition += 6; // Space between sessions
      });

      yPosition += 4; // Extra space between time blocks
    });
  });

  // Save PDF
  doc.save(`${convention.name.replace(/[^a-zA-Z0-9]/g, '_')}_Schedule.pdf`);
}
