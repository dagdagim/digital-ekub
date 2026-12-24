'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui';
import { useT } from '@/i18n/I18n';
import { lengthOf, VIDEOS, type Video } from '@/lib/videos';

/** A video as a small gold poster: what it shows, in the app's wide type, and how long it is. */
export function VideoCard({ video, current = false }: { video: Video; current?: boolean }) {
  const t = useT();
  return (
    <Link
      href={`/videos/${video.id}`}
      className="video-card"
      aria-current={current ? 'page' : undefined}
      aria-label={`${t(video.title)}, ${lengthOf(video.seconds)}`}
    >
      <Icon name={video.icon} />
      <strong>{t(video.title)}</strong>
      <span className="video-card-length">
        <Icon name="clock" /> {lengthOf(video.seconds)}
      </span>
    </Link>
  );
}

/** Discover's strip of videos: scroll sideways, open one to watch it. */
export function VideoStrip() {
  const t = useT();
  return (
    <section aria-labelledby="videos-title" className="video-strip">
      <div className="section-head">
        <h2 id="videos-title">{t('How-to videos')}</h2>
        <Link href="/videos">{t('See all')}</Link>
      </div>
      <div className="video-cards" role="list">
        {VIDEOS.map((v) => (
          <div role="listitem" key={v.id}>
            <VideoCard video={v} />
          </div>
        ))}
      </div>
    </section>
  );
}
