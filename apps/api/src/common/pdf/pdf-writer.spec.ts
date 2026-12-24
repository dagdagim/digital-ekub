import { PDFDocument } from 'pdf-lib';
import { realJpeg, samplePng } from '../../../test/fixtures/files';
import { PdfWriter } from './pdf-writer';

async function card(photo: Buffer | null) {
  const w = await PdfWriter.create({ title: 't', subject: 's' });
  await w.signatureCard({
    photo,
    signaturePng: samplePng(),
    name: 'መሰረት ታደሰ',
    date: 'Signed 24 December 2026, 14:05 (Addis Ababa)',
    caption: 'Face photo from the live face check of the ID check approved on 23 December 2026.',
  });
  return (await w.save()).toString('latin1');
}

describe('PdfWriter.signatureCard', () => {
  it('puts the face photo beside the signature', async () => {
    const pdf = await card(realJpeg());
    expect(pdf).toContain('/DCTDecode');
    expect((await PDFDocument.load(Buffer.from(pdf, 'latin1'))).getPageCount()).toBe(1);
  });

  it('without a photo, or with bytes that are not a picture, it still makes the card', async () => {
    expect(await card(null)).not.toContain('/DCTDecode');
    expect(await card(Buffer.from('not a picture'))).not.toContain('/DCTDecode');
  });
});
