import { continueRender, delayRender, staticFile } from 'remotion';

const FACES: Array<[family: string, file: string, weight: string]> = [
  ['Archivo', 'Archivo-400.ttf', '400'],
  ['Archivo', 'Archivo-500.ttf', '500'],
  ['Archivo', 'Archivo-600.ttf', '600'],
  ['Archivo', 'Archivo-700.ttf', '700'],
  ['Archivo Wide', 'ArchivoWide-700.ttf', '700'],
  ['Archivo Wide', 'ArchivoWide-800.ttf', '800'],
];

let loaded = false;

/** Loads the app's fonts before the first frame is captured. */
export function loadFonts(): void {
  if (loaded || typeof document === 'undefined') return;
  loaded = true;
  const handle = delayRender('fonts');
  Promise.all(
    FACES.map(async ([family, file, weight]) => {
      const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight });
      await face.load();
      (document.fonts as unknown as { add(face: FontFace): void }).add(face);
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error(err);
      continueRender(handle);
    });
}
