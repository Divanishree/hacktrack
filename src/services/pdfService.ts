import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { ActivityLog, DailyReflection, TaskItem, UserProfile } from '../types';
import { formatShortDate, isTaskOverdue } from '../utils/dateUtils';

export interface ReportExportOptions {
  reportType: 'daily' | 'weekly' | 'monthly';
  scopeLabel: string;
  targetUser?: UserProfile | null;
  users: UserProfile[];
  tasks: TaskItem[];
  reflections: DailyReflection[];
  activities: ActivityLog[];
  generatedBy: UserProfile;
}

export function generateHacktrackReportPDF(opts: ReportExportOptions): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(10, 22, 58);
  doc.rect(0, 0, pageWidth, 108, 'F');

  // Subtle violet accent strip
  doc.setFillColor(124, 58, 237);
  doc.rect(0, 104, pageWidth, 4, 'F');

  // Brand mark </> HACKTRACK
  doc.setTextColor(167, 139, 250);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('</>', 40, 48);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(22);
  doc.text('HACK', 78, 48);
  doc.setFont('helvetica', 'italic');
  doc.text('TRACK', 142, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(186, 214, 255);
  doc.text('IIT Madras Hackathon Team Journey & Productivity Report', 40, 68);

  const reportTitle = `${opts.reportType.toUpperCase()} REPORT · ${opts.scopeLabel}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(reportTitle, 40, 88);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(199, 210, 254);
  doc.text(
    `Generated: ${format(new Date(), 'MMM d, yyyy · h:mm a')}`,
    pageWidth - 40,
    46,
    { align: 'right' }
  );
  doc.text(`By: ${opts.generatedBy.displayName}`, pageWidth - 40, 62, { align: 'right' });

  // Compute Metrics
  const total = opts.tasks.length;
  const completed = opts.tasks.filter((t) => t.status === 'Completed').length;
  const overdue = opts.tasks.filter((t) => isTaskOverdue(t)).length;
  const pending = total - completed;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;

  let y = 132;

  // Summary Cards Row
  const cards = [
    { label: 'TOTAL TASKS', value: String(total), color: [37, 99, 235] },
    { label: 'COMPLETED', value: String(completed), color: [16, 185, 129] },
    { label: 'PENDING', value: String(pending), color: [245, 158, 11] },
    { label: 'OVERDUE', value: String(overdue), color: [244, 63, 94] },
    { label: 'COMPLETION', value: `${pct}%`, color: [124, 58, 237] },
  ];

  const cardW = (pageWidth - 80 - 32) / 5;
  cards.forEach((c, idx) => {
    const x = 40 + idx * (cardW + 8);
    doc.setFillColor(244, 247, 254);
    doc.roundedRect(x, y, cardW, 56, 6, 6, 'F');
    doc.setFillColor(c.color[0], c.color[1], c.color[2]);
    doc.rect(x, y, cardW, 4, 'F');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(c.label, x + 10, y + 21);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text(c.value, x + 10, y + 44);
  });

  y += 78;

  // Helper to resolve member name
  const userMap = new Map(opts.users.map((u) => [u.uid, u.displayName]));

  // Tasks Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Task Breakdown', 40, y);

  autoTable(doc, {
    startY: y + 10,
    margin: { left: 40, right: 40 },
    head: [['Task', 'Assignee', 'Category', 'Priority', 'Due Date', 'Status']],
    body: opts.tasks.length
      ? opts.tasks.map((t) => [
          t.title,
          userMap.get(t.assignedTo) || 'Team',
          t.category,
          t.priority,
          formatShortDate(t.dueDate),
          isTaskOverdue(t) ? 'Overdue' : t.status,
        ])
      : [['No tasks in selected report scope', '—', '—', '—', '—', '—']],
    headStyles: { fillColor: [18, 35, 86], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 5) {
        if (data.cell.raw === 'Overdue') data.cell.styles.textColor = [225, 29, 72];
        if (data.cell.raw === 'Completed') data.cell.styles.textColor = [5, 150, 105];
      }
    },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;

  // Reflections Table
  if (y > 680) {
    doc.addPage();
    y = 48;
  }
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Daily Reflections', 40, y);

  autoTable(doc, {
    startY: y + 10,
    margin: { left: 40, right: 40 },
    head: [['Date', 'Member', 'Accomplishments', 'Learnings', 'Tomorrow', 'Rating']],
    body: opts.reflections.length
      ? opts.reflections.slice(0, 12).map((r) => [
          formatShortDate(r.date),
          r.displayName,
          r.accomplishments,
          r.learnings,
          r.tomorrowPlan,
          `${r.rating}/5`,
        ])
      : [['—', '—', 'No reflections recorded for this period', '—', '—', '—']],
    headStyles: { fillColor: [76, 29, 149], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;

  // Activity Summary
  if (y > 680) {
    doc.addPage();
    y = 48;
  }
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Recent Activity Summary', 40, y);

  autoTable(doc, {
    startY: y + 10,
    margin: { left: 40, right: 40 },
    head: [['Member', 'Action', 'Details', 'Time']],
    body: opts.activities.length
      ? opts.activities.slice(0, 15).map((a) => [
          a.displayName,
          a.action.replace(/_/g, ' '),
          a.details,
          format(new Date(a.timestamp), 'MMM d, h:mm a'),
        ])
      : [['—', '—', 'No activity logs recorded', '—']],
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [30, 41, 59] },
  });

  // Footer page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `HACKTRACK · IIT Madras Hackathon Productivity System · Page ${i} of ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 22,
      { align: 'center' }
    );
  }

  const safeSlug = opts.scopeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`hacktrack-${opts.reportType}-${safeSlug}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
}
