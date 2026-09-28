import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RentalRequest, Equipment } from '../types';
import { UI_TEXTS } from '../constants';
import { loadTemplate, renderText } from './templateService';
import { vazirmatnFontBase64, vazirmatnBoldBase64 } from './fontData';
import { rooyaLogoBase64, tolidLogoBase64 } from './logoData';

const formatDate = (isoDate: string): string => {
  if (!isoDate) return '-';
  try {
    const d = new Date(isoDate);
    const gy = d.getFullYear(), gm = d.getMonth() + 1, gd = d.getDate();
    const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const gy2 = (gm > 2) ? (gy + 1) : gy;
    let days = 355666 + (365 * gy) + ~~((gy2 + 3) / 4) - ~~((gy2 + 99) / 100) + ~~((gy2 + 399) / 400) + gd + g_d_m[gm - 1];
    let jy = -1595 + (33 * ~~(days / 12053));
    days %= 12053;
    jy += 4 * ~~(days / 1461);
    days %= 1461;
    if (days > 365) { jy += ~~((days - 1) / 365); days = (days - 1) % 365; }
    const jm = (days < 186) ? 1 + ~~(days / 31) : 7 + ~~((days - 186) / 30);
    const jd = 1 + ((days < 186) ? (days % 31) : ((days - 186) % 30));
    return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
  } catch {
    return 'تاریخ نامعتبر';
  }
};

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  return [parseInt(h.substring(0, 2), 16), parseInt(h.substring(2, 4), 16), parseInt(h.substring(4, 6), 16)];
};

export const generateCommitmentLetterPDF = (request: RentalRequest, equipment: Equipment[]): void => {
  try {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.addFileToVFS('Vazirmatn-Regular.ttf', vazirmatnFontBase64);
  doc.addFont('Vazirmatn-Regular.ttf', 'Vazirmatn', 'normal');
  doc.addFileToVFS('Vazirmatn-Bold.ttf', vazirmatnBoldBase64);
  doc.addFont('Vazirmatn-Bold.ttf', 'Vazirmatn', 'bold');

  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const m = 10;
  const cw = pw - 2 * m;
  const blue = [0, 82, 155] as [number, number, number];
  const lightBg = [248, 248, 248] as [number, number, number];
  const gray = [120, 120, 120] as [number, number, number];

  const tmpl = loadTemplate();
  const useFont = tmpl.fontFamily || 'Vazirmatn';

  // Add uploaded custom font if present
  if (tmpl.uploadedFont) {
    try {
      doc.addFileToVFS(`${tmpl.uploadedFont.name}.ttf`, tmpl.uploadedFont.data);
      doc.addFont(`${tmpl.uploadedFont.name}.ttf`, tmpl.uploadedFont.name, 'normal');
    } catch {}
  }
  const todayStr = formatDate(new Date().toISOString());
  const templateVars: Record<string, string> = {
    studentName: request.studentName,
    studentId: request.studentId,
    department: request.department,
    contactNumber: request.contactNumber,
    email: request.email,
    todayStr,
    appName: UI_TEXTS.appName,
    requestType: request.requestType || '-',
    planCode: request.planCode || '-',
    professorName: request.professorName || '-',
    courseName: request.courseName || '-',
    eventOrgName: request.eventOrgName || '-',
  };

  const el = (id: string) => tmpl.elements.find(e => e.id === id);
  const txt = (id: string) => { const e = el(id); return e ? renderText(e.text, templateVars) : id; };
  const apply = (id: string) => {
    const e = el(id);
    if (!e) return;
    doc.setFont(useFont, e.bold ? 'bold' : 'normal');
    doc.setFontSize(e.fontSize);
    const c = hexToRgb(e.color);
    doc.setTextColor(c[0], c[1], c[2]);
  };
  const draw = (id: string) => {
    const e = el(id);
    if (!e) return;
    if (e.type === 'line') {
      const c = hexToRgb(e.color);
      doc.setDrawColor(c[0], c[1], c[2]);
      doc.setLineWidth(e.thickness || 0.3);
      doc.line(e.x, e.y, e.x + (e.width || 150), e.y);
      return;
    }
    if (e.type === 'image') {
      const b64 = id === 'logoRooya' ? rooyaLogoBase64 : id === 'logoTolid' ? tolidLogoBase64 : '';
      if (b64) {
        try { doc.addImage(b64, 'PNG', e.x, e.y, e.width || 15, e.height || 15); } catch (err) { console.error('Logo error', id, err); }
      }
      return;
    }
    apply(id);
    doc.text(txt(id), e.x, e.y, { align: e.align });
  };

  const box = (x: number, y: number, w: number, h: number, fill?: [number, number, number]) => {
    if (fill) { doc.setFillColor(fill[0], fill[1], fill[2]); doc.rect(x, y, w, h, 'F'); }
    doc.setDrawColor(200, 200, 200);
    doc.rect(x, y, w, h, 'S');
  };

  // ── Page border and top bar ──
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.5);
  doc.rect(m - 2, m - 2, pw - 2 * m + 4, ph - 2 * m + 4, 'S');
  doc.setFillColor(blue[0], blue[1], blue[2]);
  doc.rect(m - 2, m - 2, pw - 2 * m + 4, 2, 'F');

  // ── Logos & header text (drawn exactly at config positions) ──
  draw('logoRooya');
  draw('logoTolid');
  draw('orgName');
  draw('subtitle');

  draw('headerDivider');
  draw('title');
  draw('refDate');

  // ── Student info box (position from sectionInfoBox anchor) ──
  const infoBoxTop = el('sectionInfoBox')?.y ?? 49.5;
  const infoBoxH = 35;
  let y = infoBoxTop;

  box(m, y, cw, infoBoxH, lightBg);

  // Section title with underline (y follows flow, x from config)
  const siEl = el('studentInfoTitle');
  if (siEl) {
    apply('studentInfoTitle');
    doc.text(txt('studentInfoTitle'), siEl.x, y, { align: siEl.align });
  }
  y += 5;
  doc.setDrawColor(blue[0], blue[1], blue[2]);
  doc.setLineWidth(0.3);
  doc.line(m, y, m + cw, y);
  y += 2.5;

  // Info rows
  doc.setFont(useFont, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(50, 50, 50);
  const colW = cw / 2 - 18;
  const lx = m + 5;
  const rx = m + cw / 2 + 4;
  const rowH = 5;

  const infoRow = (label: string, value: string, colLeft: number) => {
    const colR = colLeft + colW;
    doc.text(label + ': ' + (value || '-'), colR, y, { align: 'right' });
  };

  y += 1.5;
  infoRow('نام و نام خانوادگی', request.studentName, lx);
  infoRow('شماره دانشجویی', request.studentId, rx);
  y += rowH;
  infoRow('رشته تحصیلی', request.department, lx);
  infoRow('شماره تماس', request.contactNumber, rx);
  y += rowH;
  infoRow('ایمیل', request.email, lx);
  infoRow('عنوان پروژه', request.projectTitle || '-', rx);
  y += rowH;
  infoRow('مسیر درخواست', request.requestType || '-', lx);
  {
    const extra =
      request.requestType === 'طرح مصوب' ? (request.planCode ? 'کد طرح: ' + request.planCode : '') :
      request.requestType === 'کار کلاسی / پروژه استاد' ? [request.professorName, request.courseName].filter(Boolean).join(' — ') :
      request.requestType === 'رویداد' ? (request.eventOrgName || '') : '';
    infoRow('مشخصات مسیر', extra || '-', rx);
  }
  y += rowH;
  infoRow('تاریخ درخواست', todayStr, lx);
  infoRow('مدت زمان پیشنهادی', `${formatDate(request.proposedStartDate)} الی ${formatDate(request.proposedEndDate)}`, rx);

  y = (el('sectionEquipment')?.y ?? 87) + 2;
  doc.setDrawColor(blue[0], blue[1], blue[2]);
  doc.setLineWidth(0.3);
  doc.line(m, y, m + cw, y);

  const eqEl = el('equipmentTitle');
  if (eqEl) {
    apply('equipmentTitle');
    doc.text(txt('equipmentTitle'), eqEl.x, y - 1.5, { align: eqEl.align });
  }
  y += 3.5;

  autoTable(doc, {
    head: [['شماره اموال', 'مدل', 'برند', 'نام', 'ردیف']],
    body: equipment.map((item, i) => [item.assetNumber, item.model, item.brand, item.name, String(i + 1)]),
    startY: y + 1,
    theme: 'striped',
    tableWidth: 'auto',
    tableLineColor: [200, 200, 200],
    tableLineWidth: 0.3,
    headStyles: {
      font: useFont, fontStyle: 'bold', halign: 'center',
      fillColor: [blue[0], blue[1], blue[2]], textColor: [255, 255, 255], fontSize: 7.5,
    },
    bodyStyles: { font: useFont, halign: 'right', fontSize: 7 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 25 },
      1: { halign: 'right', cellWidth: 25 },
      2: { halign: 'right', cellWidth: 28 },
      3: { halign: 'right' },
      4: { halign: 'center', cellWidth: 10 },
    },
    alternateRowStyles: { fillColor: [240, 245, 250] },
    margin: { left: m, right: m },
    didDrawPage: (data: any) => { y = data.cursor.y + 2; }
  });
  y += 3;

  // ── Commitment box ──
  y = (el('sectionCommitment')?.y ?? 120) + 2;
  const signAnchor = el('sectionSignatures')?.y ?? 253;
  const signTop = signAnchor;
  const availH = signTop - y - 4;
  const cBoxH = Math.max(40, availH);
  const commitFontSize = Math.max(6, Math.min(8, (cBoxH - 20) / 44 * 8 + 4));

  box(m, y, cw, cBoxH, lightBg);

  const ciEl = el('commitmentTitle');
  if (ciEl) {
    apply('commitmentTitle');
    doc.text(txt('commitmentTitle'), ciEl.x, y, { align: ciEl.align });
  }
  y += 5;
  doc.setDrawColor(blue[0], blue[1], blue[2]);
  doc.setLineWidth(0.3);
  doc.line(m, y, m + cw, y);
  y += 2.5;

  doc.setFont(useFont, 'normal');
  doc.setFontSize(commitFontSize);
  doc.setTextColor(40, 40, 40);
  const commitText = renderText(tmpl.commitmentText, templateVars);
  const split = doc.splitTextToSize(commitText, cw - 14);
  doc.text(split, m + cw - 7, y + 3, { align: 'right' });
  y += cBoxH + 5;

  // ── Signature section ──
  y = signAnchor;
  const third = cw / 3;
  doc.setDrawColor(210, 210, 210);
  doc.setLineWidth(0.3);
  doc.line(m + third, y, m + third, y + 28);
  doc.line(m + 2 * third, y, m + 2 * third, y + 28);

  const drawSignBox = (elId: string, rightX: number, colW: number) => {
    const left = rightX - colW;
    const sy = y;
    apply(elId);
    doc.text(txt(elId), rightX, sy, { align: 'right' });
    doc.setFont(useFont, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(0, 0, 0);
    const nameLbl = 'نام ';
    const lblW = doc.getTextWidth(nameLbl);
    const dasEnd = rightX - lblW - 1;
    doc.text(nameLbl, rightX, sy + 5.5, { align: 'right' });
    doc.setDrawColor(180, 180, 180);
    doc.setLineWidth(0.3);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(left + 2, sy + 5, dasEnd, sy + 5);
    doc.setLineDashPattern([], 0);
    doc.setDrawColor(100, 100, 100);
    doc.setLineWidth(0.4);
    doc.line(left, sy + 11, rightX, sy + 11);
    doc.setFontSize(7.5);
    doc.setTextColor(0, 0, 0);
    if (elId === 'signature1') {
      doc.text(`تاریخ : ${todayStr}`, rightX, sy + 20, { align: 'right' });
    } else {
      const dateLbl = 'تاریخ : ';
      const dlblW = doc.getTextWidth(dateLbl);
      const dEnd = rightX - dlblW - 1;
      doc.text(dateLbl, rightX, sy + 20, { align: 'right' });
      doc.setDrawColor(180, 180, 180);
      doc.setLineWidth(0.3);
      doc.setLineDashPattern([2, 2], 0);
      doc.line(left + 2, sy + 19.5, dEnd, sy + 19.5);
      doc.setLineDashPattern([], 0);
    }
  };

  const gap = 3;
  const sw = third - gap;
  drawSignBox('signature1', m + cw - gap - 1, sw);
  drawSignBox('signature2', m + 2 * third - gap, sw);
  drawSignBox('signature3', m + third - gap, sw);

  // ── Footer ──
  draw('footerDivider');
  draw('footer');
  doc.setFillColor(blue[0], blue[1], blue[2]);
  doc.rect(m - 2, ph - m + 0.5, pw - 2 * m + 4, 1.2, 'F');

  doc.save(`commitment_letter_${request.studentId}_${Date.now()}.pdf`);
  } catch (err) {
    console.error('PDF generation error:', err);
    alert('خطا در تولید PDF: ' + (err instanceof Error ? err.message : 'خطای ناشناخته'));
  }
};
