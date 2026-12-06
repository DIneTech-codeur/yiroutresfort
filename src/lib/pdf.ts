// Générateur PDF minimal, sans dépendance : A4 paysage, en-tête, cartes de synthèse, tableau sur plusieurs pages.
// Fonctionne entièrement dans le navigateur (donc aussi hors ligne) et sur les anciens téléphones.

export type PdfColumn = { label: string; weight: number; align?: "left" | "right" };
export type PdfReport = {
  gym: string;
  title: string;
  subtitle?: string;
  infoLines?: string[];
  summary?: { label: string; value: string }[];
  columns: PdfColumn[];
  rows: string[][];
  emptyMessage?: string;
  footer?: string;
};

const W = 842;
const H = 595;
const M = 36;
const ROW_H = 20;
const HEAD_H = 24;
const FONT_SIZE = 9;

// Largeurs Helvetica (par 1000) pour les caractères ASCII 32 à 126.
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

const SPECIAL: Record<number, number> = {
  0x2019: 0x92, 0x2018: 0x91, 0x201c: 0x93, 0x201d: 0x94, 0x2013: 0x96, 0x2014: 0x97,
  0x2026: 0x85, 0x20ac: 0x80, 0x2022: 0x95,
};

function winAnsi(ch: string): number {
  const c = ch.codePointAt(0) ?? 63;
  if (c === 0x202f || c === 0xa0 || c === 0x2009) return 32;
  if (SPECIAL[c]) return SPECIAL[c];
  if (c < 32) return 32;
  if (c < 127 || (c >= 160 && c <= 255)) return c;
  return 63;
}

function pdfText(text: string): string {
  let out = "";
  for (const ch of Array.from(text)) {
    const b = winAnsi(ch);
    if (b === 40 || b === 41 || b === 92) out += "\\" + String.fromCharCode(b);
    else if (b >= 32 && b < 127) out += String.fromCharCode(b);
    else out += "\\" + b.toString(8).padStart(3, "0");
  }
  return out;
}

function textWidth(text: string, size: number, bold = false): number {
  let total = 0;
  for (const ch of Array.from(text)) {
    const b = winAnsi(ch);
    total += b >= 32 && b <= 126 ? WIDTHS[b - 32] : 556;
  }
  return (total / 1000) * size * (bold ? 1.08 : 1);
}

function fit(text: string, maxWidth: number, size: number, bold = false): string {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (textWidth(clean, size, bold) <= maxWidth) return clean;
  const chars = Array.from(clean);
  while (chars.length > 1 && textWidth(chars.join("") + "...", size, bold) > maxWidth) chars.pop();
  return chars.join("").trimEnd() + "...";
}

const n = (value: number) => value.toFixed(2).replace(/\.00$/, "");

class Page {
  ops: string[] = [];
  text(x: number, y: number, value: string, size = FONT_SIZE, bold = false, gray = 0.1) {
    this.ops.push(`BT /${bold ? "F2" : "F1"} ${n(size)} Tf ${n(gray)} g ${n(x)} ${n(H - y)} Td (${pdfText(value)}) Tj ET`);
  }
  rect(x: number, y: number, w: number, h: number, rgb: [number, number, number]) {
    this.ops.push(`${rgb.map(n).join(" ")} rg ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re f`);
  }
  line(x1: number, y1: number, x2: number, y2: number, gray = 0.8, width = 0.5) {
    this.ops.push(`${n(gray)} G ${n(width)} w ${n(x1)} ${n(H - y1)} m ${n(x2)} ${n(H - y2)} l S`);
  }
}

export function buildPdf(report: PdfReport): Uint8Array {
  const usable = W - 2 * M;
  const totalWeight = report.columns.reduce((sum, c) => sum + c.weight, 0);
  const widths = report.columns.map(c => (c.weight / totalWeight) * usable);
  const xs = widths.map((_, i) => M + widths.slice(0, i).reduce((a, b) => a + b, 0));

  const infoCount = (report.infoLines ?? []).filter(Boolean).length;
  const headerHeight = 62 + infoCount * 12;
  const summaryHeight = report.summary?.length ? 62 : 0;
  const bottom = H - 40;

  // Répartition des lignes par page
  const pages: string[][][] = [];
  let index = 0;
  const firstStart = M + headerHeight + summaryHeight + 8 + HEAD_H;
  const nextStart = M + 30 + HEAD_H;
  const firstCap = Math.max(1, Math.floor((bottom - firstStart) / ROW_H));
  const nextCap = Math.max(1, Math.floor((bottom - nextStart) / ROW_H));
  pages.push(report.rows.slice(0, firstCap));
  index = firstCap;
  while (index < report.rows.length) {
    pages.push(report.rows.slice(index, index + nextCap));
    index += nextCap;
  }

  const generated = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Porto-Novo", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date());

  const rendered = pages.map((slice, pageIndex) => {
    const page = new Page();
    let y: number;
    if (pageIndex === 0) {
      page.rect(M, M, 5, 40, [1, 0.42, 0.17]);
      page.text(M + 14, M + 16, fit(report.gym, usable - 14, 17, true), 17, true, 0.08);
      page.text(M + 14, M + 34, fit(report.title, usable - 14, 11, true), 11, true, 0.3);
      let infoY = M + 54;
      for (const line of (report.infoLines ?? []).filter(Boolean)) {
        page.text(M + 14, infoY, fit(line, usable - 14, 8.5), 8.5, false, 0.4);
        infoY += 12;
      }
      if (report.subtitle) page.text(M + 14, infoY, fit(report.subtitle, usable - 14, 8.5), 8.5, false, 0.4);
      const stamp = `Généré le ${generated}`;
      page.text(W - M - textWidth(stamp, 8.5), M + 16, stamp, 8.5, false, 0.45);
      y = M + headerHeight;
      if (report.summary?.length) {
        const gap = 10;
        const cardW = (usable - gap * (report.summary.length - 1)) / report.summary.length;
        report.summary.forEach((item, i) => {
          const x = M + i * (cardW + gap);
          page.rect(x, y, cardW, 46, [0.96, 0.96, 0.97]);
          page.text(x + 10, y + 16, fit(item.label, cardW - 20, 8.5), 8.5, false, 0.45);
          page.text(x + 10, y + 36, fit(item.value, cardW - 20, 14, true), 14, true, 0.08);
        });
        y += summaryHeight;
      }
      y += 8;
    } else {
      page.text(M, M + 12, fit(`${report.gym} - ${report.title}`, usable, 9, true), 9, true, 0.35);
      page.line(M, M + 20, W - M, M + 20, 0.85);
      y = M + 30;
    }

    // En-tête du tableau
    page.rect(M, y, usable, HEAD_H, [0.11, 0.12, 0.15]);
    report.columns.forEach((col, i) => {
      const label = fit(col.label, widths[i] - 12, FONT_SIZE, true);
      const x = col.align === "right" ? xs[i] + widths[i] - 6 - textWidth(label, FONT_SIZE, true) : xs[i] + 6;
      page.text(x, y + 15.5, label, FONT_SIZE, true, 1);
    });
    y += HEAD_H;

    if (!slice.length) {
      page.text(M + 6, y + 15, report.emptyMessage ?? "Aucune donnée sur cette période.", 10, false, 0.4);
    }
    slice.forEach((row, r) => {
      if (r % 2 === 1) page.rect(M, y, usable, ROW_H, [0.975, 0.975, 0.98]);
      row.forEach((cell, i) => {
        const col = report.columns[i];
        const value = fit(cell, widths[i] - 12, FONT_SIZE);
        const x = col.align === "right" ? xs[i] + widths[i] - 6 - textWidth(value, FONT_SIZE) : xs[i] + 6;
        page.text(x, y + 13.5, value, FONT_SIZE, false, 0.12);
      });
      y += ROW_H;
    });
    page.line(M, y, W - M, y, 0.8);

    // Pied de page
    page.line(M, H - 32, W - M, H - 32, 0.88);
    if (report.footer) page.text(M, H - 20, fit(report.footer, usable - 80, 8), 8, false, 0.5);
    const label = `Page ${pageIndex + 1} / ${pages.length}`;
    page.text(W - M - textWidth(label, 8), H - 20, label, 8, false, 0.5);
    return page.ops.join("\n");
  });

  // Assemblage des objets PDF
  const objects: string[] = [];
  const add = (body: string) => { objects.push(body); return objects.length; };
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // Pages, rempli plus bas
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  const pageIds: number[] = [];
  for (const content of rendered) {
    const contentId = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    const pageId = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

export function downloadPdf(filename: string, report: PdfReport) {
  const blob = new Blob([buildPdf(report) as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
