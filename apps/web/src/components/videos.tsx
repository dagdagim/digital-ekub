'use client';

import Link from 'next/link';
import { useT } from '@/i18n/I18n';
import { coverSrc, lengthOf, VIDEOS, type Video } from '@/lib/videos';

/**
 * A video as its cover: a still from the video itself, with what it shows and how long it is on a
 * yellow plate, and the step number in the corner for the how-tos.
 */
export function VideoCard({ video, current = false }: { video: Video; current?: boolean }) {
  const t = useT();
  const title = t(video.title);
  const length = lengthOf(video.seconds);
  return (
    <Link
      href={`/videos/${video.id}`}
      className="video-card"
      aria-current={current ? 'page' : undefined}
      aria-label={
        video.step ? `${t('Step {n}', { n: video.step })}: ${title}, ${length}` : `${title}, ${length}`
      }
    >
      <img
        className="video-card-cover"
        src={coverSrc(video.id)}
        alt=""
        width={540}
        height={960}
        loading="lazy"
        decoding="async"
      />
      {video.step ? <span className="video-card-step">{video.step}</span> : null}
      <span className="video-card-plate">
        <strong>{title}</strong>
        <span className="video-card-length">{length}</span>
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
