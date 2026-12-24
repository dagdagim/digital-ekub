import { Composition } from 'remotion';
import { loadFonts } from './fonts';
import { GUIDES } from './howto/all';
import { CreateEkub, CREATE_EKUB_FRAMES } from './howto/CreateEkub';
import { framesOf, HowTo } from './kit/HowTo';
import { Promo, PROMO_FRAMES } from './promo/Promo';
import { FPS, H, W } from './theme';

loadFonts();

// Specs hold functions (the screens), so each guide gets its own component instead of props.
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
