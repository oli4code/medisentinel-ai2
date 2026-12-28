import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | undefined)[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface PdfReportOptions {
  title: string;
  subtitle: string;
  filename: string;
  headers: string[];
  rows: (string | number)[][];
  generatedBy: string;
  containsSimulated: boolean;
  summaryLines?: string[];
}

export function exportToPdf(opts: PdfReportOptions): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Official navy header band
  doc.setFillColor(11, 30, 59);
  doc.rect(0, 0, pageWidth, 68, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MediSentinel 1.0', 40, 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(207, 250, 254);
  doc.text('Intelligent Healthcare Resource Monitoring  ·  Republic of Rwanda', 40, 48);

  if (opts.containsSimulated) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(253, 224, 71);
    doc.text('SIMULATED DEMONSTRATION DATA', pageWidth - 40, 32, { align: 'right' });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 40, 48, { align: 'right' });

  // Report title
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(opts.title, 40, 98);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`${opts.subtitle}  ·  Prepared by: ${opts.generatedBy}`, 40, 115);

  let startY = 132;
  if (opts.summaryLines && opts.summaryLines.length > 0) {
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    opts.summaryLines.forEach((line) => {
      doc.text(line, 40, startY);
      startY += 14;
    });
    startY += 6;
  }

  autoTable(doc, {
    startY,
    head: [opts.headers],
    body: opts.rows.map((r) => r.map((v) => String(v ?? ''))),
    theme: 'striped',
    headStyles: {
      fillColor: [11, 30, 59],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
      cellPadding: 6,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [15, 23, 42],
      cellPadding: 5,
    },
    alternateRowStyles: {
      fillColor: [244, 247, 250],
    },
    margin: { left: 40, right: 40, bottom: 42 },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      const footerLeft = opts.containsSimulated
        ? 'Notice: Contains SIMULATED fictional demonstration records — not verified government data.'
        : 'MediSentinel 1.0 Official Resource Report';
      doc.text(footerLeft, 40, doc.internal.pageSize.getHeight() - 18);
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 40,
        doc.internal.pageSize.getHeight() - 18,
        { align: 'right' }
      );
    },
  });

  doc.save(opts.filename.endsWith('.pdf') ? opts.filename : `${opts.filename}.pdf`);
}
