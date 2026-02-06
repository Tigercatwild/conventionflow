import jsPDF from "jspdf";

export const PDF_THEME = {
  colors: {
    primary: [79, 70, 229] as [number, number, number], // Indigo
    secondary: [107, 114, 128] as [number, number, number], // Gray
    text: [17, 24, 39] as [number, number, number], // Dark gray
    textLight: [107, 114, 128] as [number, number, number], // Gray
    background: [249, 250, 251] as [number, number, number], // Light gray
    border: [229, 231, 235] as [number, number, number], // Border gray
    white: [255, 255, 255] as [number, number, number],
  },
  fonts: {
    title: 20,
    heading: 14,
    subheading: 12,
    body: 10,
    small: 8,
  },
  spacing: {
    margin: 20,
    section: 10,
    row: 5,
  },
};

export function addTitle(doc: jsPDF, text: string, y: number): number {
  doc.setFontSize(PDF_THEME.fonts.title);
  doc.setTextColor(...PDF_THEME.colors.primary);
  doc.text(text, PDF_THEME.spacing.margin, y);
  return y + 10;
}

export function addHeading(doc: jsPDF, text: string, y: number): number {
  doc.setFontSize(PDF_THEME.fonts.heading);
  doc.setTextColor(...PDF_THEME.colors.text);
  doc.text(text, PDF_THEME.spacing.margin, y);
  return y + 8;
}

export function addText(doc: jsPDF, text: string, y: number, color: [number, number, number] = PDF_THEME.colors.text): number {
  doc.setFontSize(PDF_THEME.fonts.body);
  doc.setTextColor(...color);
  doc.text(text, PDF_THEME.spacing.margin, y);
  return y + 6;
}

export function addFooter(doc: jsPDF, pageNumber: number) {
  const pageHeight = doc.internal.pageSize.height;
  doc.setFontSize(PDF_THEME.fonts.small);
  doc.setTextColor(...PDF_THEME.colors.textLight);
  doc.text(
    `Generated on ${new Date().toLocaleDateString()} | Page ${pageNumber}`,
    PDF_THEME.spacing.margin,
    pageHeight - 10
  );
}
