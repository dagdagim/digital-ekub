import { Composition } from 'remotion';
import { loadFonts } from './fonts';
import { GUIDES } from './howto/all';
import { CreateEkub, CREATE_EKUB_FRAMES } from './howto/CreateEkub';
import { framesOf, HowTo } from './kit/HowTo';
import { Huss } from './huss/Huss';
import { HussV2 } from './huss2/Movie';
import { HUSS2_FRAMES } from './huss2/timeline';
import { HUSS_FRAMES } from './huss/timeline';
import { Promo, PROMO_FRAMES } from './promo/Promo';
import { FPS, H, W } from './theme';

loadFonts();

// Specs hold functions (the screens), so each guide gets its own component instead of props.
const HussMusic = () => <Huss music />;
const HussSfx = () => <Huss music={false} />;
const HussV2Full = () => <HussV2 />;
const HussV2NoVoice = () => <HussV2 voices={false} />;
const HussV2Sfx = () => <HussV2 music={false} />;

const VIEWS = new Map(GUIDES.map((spec) => [spec.id, () => <HowTo spec={spec} />]));

/** Every video, vertical (9:16) for phones, Telegram and social feeds. */
export function Root() {
  return (
    <>
      <Composition
        id="promo"
        component={Promo}
        durationInFrames={PROMO_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      <Composition
        id="how-to-create-ekub"
        component={CreateEkub}
        durationInFrames={CREATE_EKUB_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      {/* The TikTok "ሁስ!" promo: with its music bed, and with effects only (for the trend sound). */}
      <Composition
        id="huss"
        component={HussMusic}
        durationInFrames={HUSS_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      <Composition
        id="huss-sfx"
        component={HussSfx}
        durationInFrames={HUSS_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      {/* v2: the BEFORE/AFTER mini-movie, with voices; without (to record real ones); without music. */}
      <Composition
        id="huss-v2"
        component={HussV2Full}
        durationInFrames={HUSS2_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      <Composition
        id="huss-v2-novoice"
        component={HussV2NoVoice}
        durationInFrames={HUSS2_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      <Composition
        id="huss-v2-sfx"
        component={HussV2Sfx}
        durationInFrames={HUSS2_FRAMES}
        fps={FPS}
        width={W}
        height={H}
      />
      {GUIDES.map((spec) => (
        <Composition
          key={spec.id}
          id={spec.id}
          component={VIEWS.get(spec.id)!}
          durationInFrames={framesOf(spec)}
          fps={FPS}
          width={W}
          height={H}
        />
      ))}
    </>
  );
}
