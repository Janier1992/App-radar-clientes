import { BusinessLead, SellerProfile } from '../types';
import { OutreachSettings } from './outreachSettings';
import { downloadBlob, pdfText, stamp } from './historyExport';
import { qrDataUrl } from './qr';
import { Diagnosis } from './reputationDiagnosis';
import { reviewLink } from './reputation';

type RGB = [number, number, number];
const INK: RGB = [30, 41, 59];
const MUTED: RGB = [100, 116, 139];
const GREEN: RGB = [4, 120, 87];
const AMBER: RGB = [180, 83, 9];

/** Nombre corto para la tabla: que siempre quepa en una línea. */
const short = (name: string, max = 46) => (name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name);

/**
 * Diagnóstico de reputación (PDF) para entregar como muestra gratuita: la ficha del negocio frente a otros
 * de su zona, los hallazgos, qué haríamos y un QR a su propia página de reseñas. Los datos se consultan al generarlo.
 */
export async function exportReputationPdf(opts: {
  lead: BusinessLead;
  competitors: BusinessLead[];
  diagnosis: Diagnosis;
  zone: string;
  seller: SellerProfile;
  settings: OutreachSettings;
}) {
  const { lead, competitors, diagnosis, zone, seller, settings } = opts;
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 44;
  const date = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  let y = 0;

  const ensure = (needed: number) => {
    if (y + needed > H - 56) {
      doc.addPage();
      y = 48;
    }
  };
  const text = (value: string, x: number, size: number, o: { bold?: boolean; color?: RGB; maxWidth?: number; gap?: number } = {}) => {
    doc.setFont('helvetica', o.bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(pdfText(value), o.maxWidth ?? W - M - x) as string[];
    ensure(lines.length * size * 1.35);
    doc.setTextColor(...(o.color ?? INK));
    y += size;
    lines.forEach((line, i) => doc.text(line, x, y + i * size * 1.35));
    y += (lines.length - 1) * size * 1.35 + (o.gap ?? 5);
  };
  const heading = (title: string) => {
    ensure(60);
    y += 14;
    doc.setFillColor(16, 185, 129);
    doc.rect(M, y, 3, 14, 'F');
    text(title, M + 10, 13, { bold: true, color: [15, 23, 42], gap: 8 });
  };

  // Cabecera
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, W, 108, 'F');
  doc.setFillColor(16, 185, 129);
  doc.rect(0, 108, W, 3, 'F');
  y = 24;
  text('Diagnóstico de reputación en Google', M, 10, { color: [148, 163, 184] });
  text(short(lead.name, 42), M, 21, { bold: true, color: [255, 255, 255], gap: 8 });
  text([zone, date].filter(Boolean).join(' · '), M, 10, { color: [203, 213, 225] });
  y = 118;

  // Comparación
  if (competitors.length > 0) {
    heading('Tu ficha frente a negocios similares');
    const cols = { name: M + 10, rating: W - M - 150, count: W - M - 10 };
    const row = (name: string, rating: string, count: string, kind: 'head' | 'own' | 'other') => {
      ensure(26);
      if (kind !== 'other') {
        doc.setFillColor(...((kind === 'head' ? [241, 245, 249] : [236, 253, 245]) as RGB));
        doc.rect(M, y, W - 2 * M, 24, 'F');
      }
      doc.setFont('helvetica', kind === 'other' ? 'normal' : 'bold');
      doc.setFontSize(kind === 'head' ? 9 : 10.5);
      doc.setTextColor(...(kind === 'head' ? MUTED : kind === 'own' ? GREEN : INK));
      doc.text(pdfText(name), cols.name, y + 16);
      doc.text(pdfText(rating), cols.rating, y + 16, { align: 'right' });
      doc.text(pdfText(count), cols.count, y + 16, { align: 'right' });
      y += 24;
      doc.setDrawColor(226, 232, 240);
      doc.line(M, y, W - M, y);
    };
    row('Negocio', 'Calificación', 'Reseñas', 'head');
    row(`${short(lead.name, 38)} (tú)`, typeof lead.rating === 'number' ? lead.rating.toFixed(1) : 'Sin datos', String(lead.userRatingCount ?? 0), 'own');
    for (const c of competitors) row(short(c.name), (c.rating ?? 0).toFixed(1), String(c.userRatingCount ?? 0), 'other');
    y += 6;
    text(`Fuente: Google Maps, consultado el ${date}.`, M, 8.5, { color: MUTED });
  }

  // Hallazgos
  if (diagnosis.findings.length > 0) {
    heading('Lo que encontramos');
    for (const f of diagnosis.findings) {
      const before = y;
      const page = doc.getNumberOfPages();
      text(f.text, M + 82, 10.5, { gap: 7 });
      const top = doc.getNumberOfPages() === page ? before : 48;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...(f.good ? GREEN : AMBER));
      doc.text(f.good ? 'A favor' : 'Por mejorar', M + 8, top + 10);
    }
  }

  heading('Qué haríamos');
  diagnosis.actions.forEach((a, i) => text(`${i + 1}. ${a}`, M + 8, 10.5, { gap: 5 }));

  if (diagnosis.suggestReservas) {
    heading('Siguiente paso: que ningún mensaje quede sin respuesta');
    text('Algunas reseñas hablan de demoras para contestar o para pedir cita. ReservasIA es un asistente que atiende por WhatsApp, agenda y confirma citas, para resolver la causa y no solo la reseña.', M + 8, 10.5);
  }

  // Contacto y QR a su página de reseñas
  ensure(150);
  y += 14;
  doc.setDrawColor(226, 232, 240);
  doc.line(M, y, W - M, y);
  y += 12;
  const top = y;
  const link = reviewLink(lead.id);
  const textWidth = link ? W - 2 * M - 130 : W - 2 * M;
  const minutes = Math.min(60, Math.max(5, Math.round(settings.demoMinutes) || 10));
  text(`Te lo explicamos en ${minutes} minutos, sin costo ni compromiso.`, M, 11, { bold: true, maxWidth: textWidth, gap: 8 });
  const agency = seller.companyOrAgency && !seller.companyOrAgency.toLowerCase().includes((seller.name || '').toLowerCase()) ? seller.companyOrAgency : '';
  const contact = [
    [seller.name, agency].filter(Boolean).join(' · ') || seller.companyOrAgency,
    settings.cardPhone && `WhatsApp: ${settings.cardPhone}`,
    settings.cardEmail,
    settings.cardWeb,
  ].filter((v): v is string => Boolean(v));
  contact.forEach((line) => text(line, M, 10.5, { maxWidth: textWidth, gap: 4 }));
  if (link) {
    try {
      doc.addImage(await qrDataUrl(link, 300), 'PNG', W - M - 96, top, 96, 96);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(['Tu código QR', 'para pedir reseñas'], W - M - 48, top + 106, { align: 'center' });
    } catch (err) {
      console.warn('No se pudo generar el QR de reseñas:', err);
    }
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(pdfText(`Diagnóstico para ${short(lead.name)}`), M, H - 24);
    doc.text(`Página ${i} de ${pages}`, W - M, H - 24, { align: 'right' });
  }

  downloadBlob(doc.output('blob'), `diagnostico_google_${lead.name.replace(/[^\w\-]+/g, '_').slice(0, 40)}_${stamp()}.pdf`);
}
