'use client';

import { PageHead } from '@/components/ui';
import { VideoCard } from '@/components/videos';
import { useT } from '@/i18n/I18n';
import { VIDEOS } from '@/lib/videos';

/** Every video: the promos and the how-tos. */
export default function Videos() {
  const t = useT();
  return (
    <>
      <PageHead
        title={t('How-to videos')}
        sub={t('Short videos that show each step on a phone. Stuck somewhere? Watch the one for it.')}
      />
      <div className="video-grid" role="list">
        {VIDEOS.map((v) => (
          <div role="listitem" key={v.id}>
            <VideoCard video={v} />
          </div>
        ))}
      </div>
    </>
  );
}
