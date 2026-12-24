import { useCurrentFrame } from 'remotion';
import { C } from '../theme';

/** Text typed in from `at`, a character every ~2 frames with a small human unevenness. */
export function Typed({ text, at, cps = 16 }: { text: string; at: number; cps?: number }) {
  const f = useCurrentFrame();
  const elapsed = Math.max(0, f - at);
  // Uneven rhythm: some characters come a little faster than others, never random per render.
  let shown = 0;
  let t = 0;
  for (let i = 0; i < text.length; i++) {
    t += (30 / cps) * (0.7 + ((i * 37) % 10) / 16);
    if (t <= elapsed) shown = i + 1;
  }
  const typing = f >= at && shown < text.length;
  // The caret stays only while typing and a moment after, then the field lets go of it.
  const doneAt = at + Math.ceil(t);
  const caretOn = typing || (f < doneAt + 24 && Math.floor(f / 15) % 2 === 0);
  return (
    <span>
      {text.slice(0, shown)}
      {f >= at && f < doneAt + 24 && (
        <span
          style={{
            display: 'inline-block',
            width: 1.5,
            height: '1.05em',
            verticalAlign: '-0.15em',
            marginLeft: 1,
            background: C.ink,
            opacity: caretOn ? 1 : 0,
          }}
        />
      )}
    </span>
  );
}

/** "10,000" from 10000. */
export const money = (n: number) => Math.round(n).toLocaleString('en-US');
