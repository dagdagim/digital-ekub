import fontkit from '@pdf-lib/fontkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import * as QRCode from 'qrcode';

/** Same relative path from src/common/pdf and dist/common/pdf. */
const FONTS = join(__dirname, '..', '..', '..', 'assets', 'fonts');
const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;

const fontFiles = new Map<string, Buffer | null>();
function fontFile(name: string): Buffer | null {
  if (!fontFiles.has(name)) {
    const path = join(FONTS, name);
    fontFiles.set(name, existsSync(path) ? readFileSync(path) : null);
  }
  return fontFiles.get(name)!;
}

type Color = ReturnType<typeof rgb>;
const INK = rgb(0.086, 0.094, 0.114);
const MUTED = rgb(0.38, 0.38, 0.42);
const RULE = rgb(0.82, 0.82, 0.85);
const PAPER = rgb(0.988, 0.982, 0.965);
const SUN = rgb(1, 0.78, 0.173);

/** A piece of text set in one font. */
interface Run {
  text: string;
  font: PDFFont;
}

interface TextStyle {
  bold?: boolean;
  /** The face for Latin letters and digits; Ethiopic letters always use Noto Sans Ethiopic. */
  face?: 'text' | 'display' | 'code';
}

/** Printed at the foot of every page. */
export interface PageChrome {
  footer: string;
  page: (index: number, count: number) => string;
}

/**
 * A small A4 document writer for the generated PDFs (signed agreements, certificates): text that
 * wraps and flows onto new pages. Amharic letters are set in Noto Sans Ethiopic and everything
 * else (digits, Latin letters, punctuation) in Helvetica, run by run, so mixed lines such as
 * "5,000 ብር" print whole.
 */
export class PdfWriter {
  readonly margin = 56;
  private page!: PDFPage;
  private y = 0;
  private readonly glyphs = new Map<PDFFont, Set<number>>();

  private constructor(
    readonly doc: PDFDocument,
    private readonly latin: PDFFont,
    private readonly latinBold: PDFFont,
    private readonly ethiopic: PDFFont | null,
    private readonly display: PDFFont,
    private readonly code: PDFFont,
    private readonly chrome: PageChrome | null,
  ) {
    this.newPage();
  }

  static async create(meta: { title: string; subject: string; chrome?: PageChrome }): Promise<PdfWriter> {
    const doc = await PDFDocument.create();
    doc.setTitle(meta.title);
    doc.setSubject(meta.subject);
    doc.setProducer('Digital Ekub');
    doc.setCreator('Digital Ekub');
    doc.registerFontkit(fontkit);
    const ethiopicBytes = fontFile('NotoSansEthiopic-Regular.ttf');
    const displayBytes = fontFile('ArchivoWide-800.ttf');
    const latinBold = await doc.embedFont(StandardFonts.HelveticaBold);
    return new PdfWriter(
      doc,
      await doc.embedFont(StandardFonts.Helvetica),
      latinBold,
      ethiopicBytes ? await doc.embedFont(ethiopicBytes, { subset: true }) : null,
      displayBytes ? await doc.embedFont(displayBytes, { subset: true }) : latinBold,
      await doc.embedFont(StandardFonts.Courier),
      meta.chrome ?? null,
    );
  }

  get width(): number {
    return this.page.getWidth() - this.margin * 2;
  }

  get currentPage(): PDFPage {
    return this.page;
  }

  get cursor(): number {
    return this.y;
  }

  heading(text: string, size = 18): void {
    this.paragraph(text, { size, bold: true });
    this.y -= 4;
  }

  paragraph(
    text: string,
    opts: { size?: number; bold?: boolean; muted?: boolean; gap?: number; indent?: number } = {},
  ): void {
    const size = opts.size ?? 10.5;
    const x = this.margin + (opts.indent ?? 0);
    for (const line of this.wrap(text, size, this.width - (opts.indent ?? 0), opts)) {
      this.ensure(size * 1.45);
      this.text(this.page, line, x, this.y - size, size, { ...opts, color: opts.muted ? MUTED : INK });
      this.y -= size * 1.45;
    }
    this.y -= opts.gap ?? 6;
  }

  /** The two-line masthead of a branded document: the brand on the left, what it is on the right. */
  masthead(brand: string, kind: string): void {
    const top = this.y;
    this.text(this.page, brand, this.margin, top - 11, 11, { face: 'display' });
    const w = this.widthOf(kind, 9.5);
    this.text(this.page, kind, this.margin + this.width - w, top - 10.5, 9.5, { color: MUTED });
    this.y -= 34;
  }

  /** The document's title, large, in the brand face. */
  title(text: string, size = 26): void {
    for (const line of this.wrap(text, size, this.width, { face: 'display' })) {
      this.ensure(size * 1.2);
      this.text(this.page, line, this.margin, this.y - size, size, { face: 'display' });
      this.y -= size * 1.2;
    }
    this.y -= 6;
  }

  /** A section title with a hairline under it, kept on the same page as the first `keepWith` points after it. */
  section(text: string, keepWith = 20): void {
    this.ensure(44 + keepWith);
    this.y -= 14;
    this.text(this.page, text, this.margin, this.y - 12, 12, { bold: true });
    this.y -= 19;
    this.page.drawLine({
      start: { x: this.margin, y: this.y },
      end: { x: this.margin + this.width, y: this.y },
      thickness: 0.6,
      color: RULE,
    });
    this.y -= 10;
  }

  /**
   * Up to four key figures side by side on a tinted panel, each with a small label above and a
   * note below: what a reader needs before the detail.
   */
  summary(cells: { label: string; value: string; note: string }[]): void {
    const pad = 14;
    const colW = (this.width - pad * 2) / cells.length;
    const notes = cells.map((c) => this.wrap(c.note, 9, colW - 12).slice(0, 2));
    const height = pad + 11 + 6 + 20 + 6 + Math.max(...notes.map((n) => n.length)) * 12 + pad;
    const { page, top } = this.block(height + 6);
    page.drawRectangle({ x: this.margin, y: top - height, width: this.width, height, color: PAPER });
    page.drawRectangle({ x: this.margin, y: top - height, width: 3.5, height, color: SUN });
    cells.forEach((c, i) => {
      const x = this.margin + pad + i * colW;
      let y = top - pad - 8.5;
      this.text(page, this.fit(c.label, 8.5, colW - 12), x, y, 8.5, { color: MUTED });
      y -= 6 + 18;
      this.text(page, this.fit(c.value, 17, colW - 10, { face: 'display' }), x, y, 17, { face: 'display' });
      y -= 6 + 9;
      for (const line of notes[i]!) {
        this.text(page, line, x, y, 9, {});
        y -= 12;
      }
    });
  }

  /** Label on the left, value on the right; both wrap. */
  row(label: string, value: string, size = 10, labelWidth = 150): void {
    const labels = this.wrap(label, size - 0.5, labelWidth - 14);
    const lines = this.wrap(value, size, this.width - labelWidth);
    const height = size * 1.45 * Math.max(lines.length, labels.length);
    this.ensure(height);
    let ly = this.y - size;
    for (const line of labels) {
      this.text(this.page, line, this.margin, ly, size - 0.5, { color: MUTED });
      ly -= size * 1.45;
    }
    let vy = this.y - size;
    for (const line of lines) {
      this.text(this.page, line, this.margin + labelWidth, vy, size, {});
      vy -= size * 1.45;
    }
    this.y -= height + 4;
  }

  /**
   * A machine code (a fingerprint, a reference) under a label, in a fixed-width face, with one
   * plain line on what it is for.
   */
  codeRow(label: string, value: string, note: string, labelWidth = 150): void {
    const labels = this.wrap(label, 9.5, labelWidth - 14);
    const codes = this.wrap(value, 8.5, this.width - labelWidth, { face: 'code' });
    const notes = this.wrap(note, 8.5, this.width - labelWidth);
    const height = Math.max(labels.length * 13, codes.length * 11.5 + 3 + notes.length * 11.5);
    this.ensure(height);
    let ly = this.y - 9.5;
    for (const line of labels) {
      this.text(this.page, line, this.margin, ly, 9.5, { color: MUTED });
      ly -= 13;
    }
    let y = this.y - 9;
    for (const line of codes) {
      this.text(this.page, line, this.margin + labelWidth, y, 8.5, { face: 'code' });
      y -= 11.5;
    }
    y -= 3;
    for (const line of notes) {
      this.text(this.page, line, this.margin + labelWidth, y, 8.5, { color: MUTED });
      y -= 11.5;
    }
    this.y -= height + 8;
  }

  /** Someone's own words, set off by a bar on the left. */
  quote(text: string, size = 10): void {
    const lines = this.wrap(text, size, this.width - 18);
    for (const [i, line] of lines.entries()) {
      this.ensure(size * 1.5);
      this.page.drawRectangle({
        x: this.margin,
        y: this.y - size * 1.5 + (i === lines.length - 1 ? 2 : 0),
        width: 2,
        height: size * 1.5 - (i === lines.length - 1 ? 2 : 0),
        color: RULE,
      });
      this.text(this.page, line, this.margin + 14, this.y - size - 1, size, {});
      this.y -= size * 1.5;
    }
    this.y -= 6;
  }

  rule(): void {
    this.ensure(14);
    this.y -= 6;
    this.page.drawLine({
      start: { x: this.margin, y: this.y },
      end: { x: this.margin + this.width, y: this.y },
      thickness: 0.6,
      color: RULE,
    });
    this.y -= 10;
  }

  /** Reserve `height` points on this page (a new page if it does not fit) and return its top. */
  block(height: number): { page: PDFPage; top: number } {
    this.ensure(height);
    const top = this.y;
    this.y -= height;
    return { page: this.page, top };
  }

  async png(bytes: Buffer, maxWidth: number, maxHeight: number): Promise<void> {
    const image = await this.doc.embedPng(bytes);
    const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
    const w = image.width * scale;
    const h = image.height * scale;
    const { page, top } = this.block(h + 8);
    page.drawImage(image, { x: this.margin, y: top - h, width: w, height: h });
  }

  /**
   * The signature card of a signed document: the signer's face photo on the left; on the right
   * their drawn signature on a signature line, their name and the date, and a line about where
   * the photo comes from. Without a photo, a framed note says so.
   */
  async signatureCard(input: {
    photo: Buffer | null;
    signaturePng: Buffer;
    name: string;
    date: string;
    caption: string;
    noPhoto?: string;
  }): Promise<void> {
    const height = 168;
    const { page, top } = this.block(height);
    const x = this.margin;
    const pad = 14;
    page.drawRectangle({
      x,
      y: top - height + 8,
      width: this.width,
      height: height - 8,
      color: PAPER,
      borderColor: RULE,
      borderWidth: 0.8,
    });

    // The face photo, kept in its own shape (a portrait from the phone), framed.
    const boxH = height - 8 - pad * 2;
    const boxTop = top - pad;
    let photoW = boxH * 0.75;
    const image = input.photo ? await this.embedPhoto(input.photo) : null;
    if (image) {
      photoW = Math.min(Math.max((boxH * image.width) / image.height, boxH * 0.56), boxH * 0.9);
      page.drawImage(image, { x: x + pad, y: boxTop - boxH, width: photoW, height: boxH });
      page.drawRectangle({
        x: x + pad,
        y: boxTop - boxH,
        width: photoW,
        height: boxH,
        borderColor: INK,
        borderWidth: 0.6,
      });
    } else {
      page.drawRectangle({
        x: x + pad,
        y: boxTop - boxH,
        width: photoW,
        height: boxH,
        color: rgb(0.95, 0.95, 0.96),
        borderColor: RULE,
        borderWidth: 0.6,
      });
      let ny = boxTop - boxH / 2 + 6;
      for (const line of this.wrap(input.noPhoto ?? 'No verified face photo', 8.5, photoW - 12)) {
        const w = this.widthOf(line, 8.5);
        this.text(page, line, x + pad + (photoW - w) / 2, ny, 8.5, { color: MUTED });
        ny -= 11;
      }
    }

    // The signature, standing on its line; name and date under the line.
    const rx = x + pad + photoW + 22;
    const rw = x + this.width - pad - rx;
    const sig = await this.doc.embedPng(input.signaturePng);
    const lineY = boxTop - 78;
    const scale = Math.min(rw / sig.width, 66 / sig.height, 1);
    page.drawImage(sig, { x: rx, y: lineY + 3, width: sig.width * scale, height: sig.height * scale });
    page.drawLine({ start: { x: rx, y: lineY }, end: { x: rx + rw, y: lineY }, thickness: 0.8, color: INK });

    let y = lineY - 17;
    for (const line of this.wrap(input.name, 12.5, rw, { bold: true })) {
      this.text(page, line, rx, y, 12.5, { bold: true });
      y -= 16;
    }
    this.text(page, this.fit(input.date, 9.5, rw), rx, y + 1, 9.5, {});
    y -= 15;
    for (const line of this.wrap(input.caption, 8.5, rw)) {
      this.text(page, line, rx, y, 8.5, { color: MUTED });
      y -= 11;
    }
  }

  /** A JPEG or PNG by its first bytes (not by what it was called); null for anything else. */
  private async embedPhoto(bytes: Buffer): Promise<PDFImage | null> {
    // A copy that starts at offset 0: pdf-lib's JPEG reader looks at the whole underlying
    // ArrayBuffer, and small or sliced Buffers sit part-way into a shared one.
    const own = new Uint8Array(bytes);
    try {
      if (own[0] === 0xff && own[1] === 0xd8) return await this.doc.embedJpg(own);
      if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])))
        return await this.doc.embedPng(own);
    } catch {
      // An image pdf-lib cannot read: the card says there is no photo.
    }
    return null;
  }

  /**
   * A QR code drawn as vector squares (sharp at any zoom, no image decoding), with a caption to
   * its right.
   */
  qr(text: string, size: number, caption: string[] = []): void {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const quiet = 4; // the standard blank border, so phones scan it reliably
    const cell = size / (n + quiet * 2);
    const { page, top } = this.block(size + 8);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.modules.get(r, c)) continue;
        page.drawRectangle({
          x: this.margin + (c + quiet) * cell,
          y: top - (r + quiet + 1) * cell,
          width: cell,
          height: cell,
          color: INK,
        });
      }
    }
    let y = top - 14;
    for (const line of caption) {
      for (const part of this.wrap(line, 9, this.width - size - 16)) {
        this.text(page, part, this.margin + size + 16, y, 9, { color: MUTED });
        y -= 13;
      }
    }
  }

  async save(): Promise<Buffer> {
    if (this.chrome) {
      const pages = this.doc.getPages();
      pages.forEach((page, i) => {
        const y = 34;
        page.drawLine({
          start: { x: this.margin, y: y + 12 },
          end: { x: this.margin + this.width, y: y + 12 },
          thickness: 0.5,
          color: RULE,
        });
        const label = this.chrome!.page(i + 1, pages.length);
        const lw = this.widthOf(label, 8);
        this.text(page, this.fit(this.chrome!.footer, 8, this.width - lw - 24), this.margin, y, 8, {
          color: MUTED,
        });
        this.text(page, label, this.margin + this.width - lw, y, 8, { color: MUTED });
      });
    }
    return Buffer.from(await this.doc.save({ useObjectStreams: false }));
  }

  private newPage(): void {
    this.page = this.doc.addPage([595.28, 841.89]);
    this.y = this.page.getHeight() - this.margin;
    if (this.chrome) {
      // A thin band of the brand's sun yellow across the top edge of every page.
      this.page.drawRectangle({
        x: 0,
        y: this.page.getHeight() - 6,
        width: this.page.getWidth(),
        height: 6,
        color: SUN,
      });
    }
  }

  private ensure(height: number): void {
    const bottom = this.chrome ? this.margin + 14 : this.margin;
    if (this.y - height < bottom) this.newPage();
  }

  private base(style: TextStyle): PDFFont {
    if (style.face === 'display') return this.display;
    if (style.face === 'code') return this.code;
    return style.bold ? this.latinBold : this.latin;
  }

  /**
   * The text cut into runs by script: Ethiopic letters in Noto Sans Ethiopic, the rest in the
   * style's Latin face; spaces stay with the run they are in. A character the run's font
   * cannot draw becomes "?" instead of failing the whole document.
   */
  private runs(text: string, style: TextStyle): Run[] {
    const base = this.base(style);
    const runs: Run[] = [];
    for (const c of text.replace(/\s+/g, ' ')) {
      const prev = runs[runs.length - 1];
      const font = c === ' ' && prev ? prev.font : this.ethiopic && ETHIOPIC.test(c) ? this.ethiopic : base;
      const glyph = this.has(font, c) ? c : '?';
      if (prev && prev.font === font) prev.text += glyph;
      else runs.push({ text: glyph, font });
    }
    return runs;
  }

  private has(font: PDFFont, c: string): boolean {
    let set = this.glyphs.get(font);
    if (!set) {
      set = new Set(font.getCharacterSet());
      this.glyphs.set(font, set);
    }
    return set.has(c.codePointAt(0)!);
  }

  private widthOf(text: string, size: number, style: TextStyle = {}): number {
    return this.runs(text, style).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, size), 0);
  }

  private text(
    page: PDFPage,
    text: string,
    x: number,
    y: number,
    size: number,
    style: TextStyle & { color?: Color },
  ): void {
    let at = x;
    for (const run of this.runs(text, style)) {
      page.drawText(run.text, { x: at, y, size, font: run.font, color: style.color ?? INK });
      at += run.font.widthOfTextAtSize(run.text, size);
    }
  }

  /** One line that fits `width`, shortened with an ellipsis when it does not. */
  private fit(text: string, size: number, width: number, style: TextStyle = {}): string {
    if (this.widthOf(text, size, style) <= width) return text;
    let cut = text;
    while (cut.length > 1 && this.widthOf(`${cut}...`, size, style) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}...`;
  }

  private wrap(text: string, size: number, width: number, style: TextStyle = {}): string[] {
    // Long unbroken strings (hashes, ids) are split so they never run off the page.
    const words = text
      .replace(/\s+/g, ' ')
      .split(' ')
      .flatMap((w) => {
        if (this.widthOf(w, size, style) <= width) return [w];
        const parts: string[] = [];
        let part = '';
        for (const c of w) {
          if (part && this.widthOf(part + c, size, style) > width) {
            parts.push(part);
            part = '';
          }
          part += c;
        }
        return part ? [...parts, part] : parts;
      });
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (this.widthOf(next, size, style) <= width || !line) {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }
}
