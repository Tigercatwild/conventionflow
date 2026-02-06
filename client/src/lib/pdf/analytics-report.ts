import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { PDF_THEME, addTitle, addHeading, addText, addFooter } from "./pdf-theme";
import type { ConventionWithDetails } from "@shared/schema";

const SESSION_TYPE_LABELS: Record<string, string> = {
  paper: "Paper Sessions",
  poster: "Poster Sessions",
  workshop: "Workshops",
  keynote: "Keynotes",
  ceremony: "Ceremonies",
  plenary: "Plenary Sessions",
};

interface ConventionStats {
  totalSessions: number;
  totalPapers: number;
  sessionsByType: Record<string, number>;
  roomsRequired: number;
  totalTimeBlocks: number;
  averageSessionsPerBlock: number;
}

interface AnalyticsExportData {
  convention: ConventionWithDetails;
  stats: ConventionStats;
}

export function exportAnalyticsPdf(data: AnalyticsExportData) {
  const { convention, stats } = data;
  const doc = new jsPDF();
  
  let yPosition = PDF_THEME.spacing.margin;

  // Title
  yPosition = addTitle(doc, `${convention.name} - Analytics Report`, yPosition);
  yPosition = addText(doc, `Generated on ${new Date().toLocaleString()}`, yPosition, PDF_THEME.colors.textLight);
  yPosition += 10;

  // Convention Summary
  yPosition = addHeading(doc, "Convention Overview", yPosition);
  const summaryData = [
    ["Duration", `${convention.days} day${convention.days !== 1 ? 's' : ''}`],
    ["Max Concurrent Sessions", `${convention.concurrentSessions} tracks`],
    ["Default Room Capacity", `${convention.roomCapacity || 100} people`],
  ];

  autoTable(doc, {
    startY: yPosition,
    body: summaryData,
    theme: "plain",
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 60 },
      1: { cellWidth: 80 },
    },
    bodyStyles: {
      fontSize: PDF_THEME.fonts.body,
    },
    margin: { left: PDF_THEME.spacing.margin },
  });

  yPosition = (doc as any).lastAutoTable.finalY + 15;

  // Key Metrics
  yPosition = addHeading(doc, "Key Metrics", yPosition);
  const metricsData = [
    ["Total Sessions", stats.totalSessions.toString()],
    ["Total Papers", stats.totalPapers.toString()],
    ["Rooms Required", stats.roomsRequired.toString()],
    ["Time Blocks", stats.totalTimeBlocks.toString()],
  ];

  if (stats.averageSessionsPerBlock > 0) {
    metricsData.push(["Avg Sessions per Block", stats.averageSessionsPerBlock.toFixed(1)]);
    const utilization = (stats.averageSessionsPerBlock / convention.concurrentSessions) * 100;
    metricsData.push(["Room Utilization", `${utilization.toFixed(0)}%`]);
  }

  autoTable(doc, {
    startY: yPosition,
    body: metricsData,
    theme: "striped",
    headStyles: {
      fillColor: PDF_THEME.colors.primary as any,
    },
    alternateRowStyles: {
      fillColor: PDF_THEME.colors.background as any,
    },
    columnStyles: {
      0: { fontStyle: "bold", cellWidth: 80 },
      1: { cellWidth: 60, halign: "right", fontStyle: "bold" },
    },
    bodyStyles: {
      fontSize: PDF_THEME.fonts.body,
    },
    margin: { left: PDF_THEME.spacing.margin },
  });

  yPosition = (doc as any).lastAutoTable.finalY + 15;

  // Session Distribution
  if (stats.totalSessions > 0) {
    yPosition = addHeading(doc, "Session Distribution by Type", yPosition);
    
    const distributionData = Object.entries(stats.sessionsByType || {}).map(([type, count]) => {
      const percentage = (count / stats.totalSessions) * 100;
      return [
        SESSION_TYPE_LABELS[type] || type,
        count.toString(),
        `${percentage.toFixed(1)}%`,
      ];
    });

    autoTable(doc, {
      startY: yPosition,
      head: [["Session Type", "Count", "Percentage"]],
      body: distributionData,
      theme: "grid",
      headStyles: {
        fillColor: PDF_THEME.colors.primary as any,
        textColor: PDF_THEME.colors.white as any,
        fontSize: PDF_THEME.fonts.body,
        fontStyle: "bold",
      },
      bodyStyles: {
        fontSize: PDF_THEME.fonts.body,
      },
      columnStyles: {
        0: { cellWidth: 80 },
        1: { cellWidth: 40, halign: "center" },
        2: { cellWidth: 40, halign: "center" },
      },
      alternateRowStyles: {
        fillColor: PDF_THEME.colors.background as any,
      },
      margin: { left: PDF_THEME.spacing.margin },
      didDrawPage: () => {
        addFooter(doc, doc.internal.pages.length - 1);
      },
    });
  }

  // Add footer to first page if not already added
  if (doc.internal.pages.length === 2) { // jsPDF starts with 2 pages
    addFooter(doc, 1);
  }

  // Save PDF
  doc.save(`${convention.name.replace(/[^a-zA-Z0-9]/g, '_')}_Report.pdf`);
}
