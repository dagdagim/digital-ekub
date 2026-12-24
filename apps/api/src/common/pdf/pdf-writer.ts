import fontkit from '@pdf-lib/fontkit';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFFont, PDFImage, PDFPage, rgb, StandardFonts } from 'pdf-lib';
import * as QRCode from 'qrcode';

/** Same relative path from src/common/pdf and dist/common/pdf. */
const ETHIOPIC_FONT = join(__dirname, '..', '..', '..', 'assets', 'fonts', 'NotoSansEthiopic-Regular.ttf');
const ETHIOPIC = /[\u1200-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]/;

let ethiopicBytes: Buffer | null | undefined;
function ethiopicFont(): Buffer | null {
  if (ethiopicBytes === undefined)
    ethiopicBytes = existsSync(ETHIOPIC_FONT) ? readFileSync(ETHIOPIC_FONT) : null;
  return ethiopicBytes;
}

const INK = rgb(0.11, 0.11, 0.12);
const MUTED = rgb(0.38, 0.38, 0.42);
const RULE = rgb(0.82, 0.82, 0.85);
const PAPER = rgb(0.988, 0.982, 0.965);

/**
 * A small A4 document writer for the generated PDFs (signed agreements, certificates): text that
 * wraps and flows onto new pages, Amharic set in Noto Sans Ethiopic, the rest in Helvetica.
 */
export class PdfWriter {
  readonly margin = 56;
  private page!: PDFPage;
  private y = 0;

  private constructor(
    readonly doc: PDFDocument,
    private readonly latin: PDFFont,
    private readonly latinBold: PDFFont,
    private readonly ethiopic: PDFFont | null,
  ) {
    this.newPage();
  }

  static async create(meta: { title: string; subject: string }): Promise<PdfWriter> {
    const doc = await PDFDocument.create();
    doc.setTitle(meta.title);
    doc.setSubject(meta.subject);
    doc.setProducer('Digital Ekub');
    doc.setCreator('Digital Ekub');
    const bytes = ethiopicFont();
    let ethiopic: PDFFont | null = null;
    if (bytes) {
      doc.registerFontkit(fontkit);
      ethiopic = await doc.embedFont(bytes, { subset: true });
    }
    return new PdfWriter(
      doc,
      await doc.embedFont(StandardFonts.Helvetica),
      await doc.embedFont(StandardFonts.HelveticaBold),
      ethiopic,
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

  paragraph(text: string, opts: { size?: number; bold?: boolean; muted?: boolean; gap?: number } = {}): void {
    const size = opts.size ?? 10.5;
    const font = this.fontFor(text, opts.bold);
    for (const line of this.wrap(this.safe(text, font), font, size, this.width)) {
      this.ensure(size * 1.45);
      this.page.drawText(line, {
        x: this.margin,
        y: this.y - size,
        size,
        font,
        color: opts.muted ? MUTED : INK,
      });
      this.y -= size * 1.45;
    }
    this.y -= opts.gap ?? 6;
  }

  /** Label on the left, value on the right; the value wraps. */
  row(label: string, value: string, size = 10): void {
    const labelWidth = 170;
    const font = this.fontFor(value);
    const lines = this.wrap(this.safe(value, font), font, size, this.width - labelWidth);
    this.ensure(size * 1.45 * lines.length);
    this.page.drawText(this.safe(label, this.latin), {
      x: this.margin,
      y: this.y - size,
      size,
      font: this.latin,
      color: MUTED,
    });
    for (const line of lines) {
      this.page.drawText(line, { x: this.margin + labelWidth, y: this.y - size, size, font, color: INK });
      this.y -= size * 1.45;
    }
    this.y -= 3;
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
      for (const line of this.wrap('No verified face photo', this.latin, 8.5, photoW - 12)) {
        const w = this.latin.widthOfTextAtSize(line, 8.5);
        page.drawText(line, {
          x: x + pad + (photoW - w) / 2,
          y: ny,
          size: 8.5,
          font: this.latin,
          color: MUTED,
        });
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
    const nameFont = this.fontFor(input.name, true);
    for (const line of this.wrap(this.safe(input.name, nameFont), nameFont, 12.5, rw)) {
      page.drawText(line, { x: rx, y, size: 12.5, font: nameFont, color: INK });
      y -= 16;
    }
    const dateFont = this.fontFor(input.date);
    page.drawText(this.safe(input.date, dateFont), {
      x: rx,
      y: y + 1,
      size: 9.5,
      font: dateFont,
      color: INK,
    });
    y -= 15;
    const capFont = this.fontFor(input.caption);
    for (const line of this.wrap(this.safe(input.caption, capFont), capFont, 8.5, rw)) {
      page.drawText(line, { x: rx, y, size: 8.5, font: capFont, color: MUTED });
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
      const font = this.fontFor(line);
      for (const part of this.wrap(this.safe(line, font), font, 9, this.width - size - 16)) {
        page.drawText(part, { x: this.margin + size + 16, y, size: 9, font, color: MUTED });
        y -= 13;
      }
    }
  }

  async save(): Promise<Buffer> {
    return Buffer.from(await this.doc.save({ useObjectStreams: false }));
  }

  private newPage(): void {
    this.page = this.doc.addPage([595.28, 841.89]);
    this.y = this.page.getHeight() - this.margin;
  }

  private ensure(height: number): void {
    if (this.y - height < this.margin) this.newPage();
  }

  private fontFor(text: string, bold = false): PDFFont {
    if (this.ethiopic && ETHIOPIC.test(text)) return this.ethiopic;
    return bold ? this.latinBold : this.latin;
  }

  /** Drop characters the chosen font cannot draw instead of failing the whole document. */
  private safe(text: string, font: PDFFont): string {
    const glyphs = new Set(font.getCharacterSet());
    return [...text.replace(/\s+/g, ' ')]
      .map((c) => (glyphs.has(c.codePointAt(0)!) ? c : c === ' ' ? ' ' : '?'))
      .join('');
  }

  private wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    // Long unbroken strings (hashes, ids) are split so they never run off the page.
    const words = text.split(' ').flatMap((w) => {
      if (font.widthOfTextAtSize(w, size) <= width) return [w];
      const parts: string[] = [];
      let part = '';
      for (const c of w) {
        if (part && font.widthOfTextAtSize(part + c, size) > width) {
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
      if (font.widthOfTextAtSize(next, size) <= width || !line) {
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
