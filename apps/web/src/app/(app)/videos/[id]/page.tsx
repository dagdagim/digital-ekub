'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { EmptyState, Icon, PageHead } from '@/components/ui';
import { VideoCard } from '@/components/videos';
import { useT } from '@/i18n/I18n';
import { coverSrc, lengthOf, videoById, videoSrc, VIDEOS } from '@/lib/videos';

/** One video, played here, with the others beside it. */
export default function WatchVideo() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const video = videoById(id);
  // Remembered per video, so moving to the next one starts fresh.
  const [failedId, setFailedId] = useState<string | null>(null);
  const failed = failedId === id;
  if (!video) {
    return (
      <div className="card">
        <EmptyState
          icon="search"
          title={t('This video is not here')}
          body={t('It may have been renamed. Every video is on the videos page.')}
          action={
            <Link href="/videos" className="button primary small">
              {t('All videos')}
            </Link>
          }
        />
      </div>
    );
  }
  const next = VIDEOS[(VIDEOS.indexOf(video) + 1) % VIDEOS.length]!;
  return (
    <>
      <PageHead title={t(video.title)} sub={lengthOf(video.seconds)} />
      <div className="watch">
        <div className="watch-player">
          {failed ? (
            <div className="watch-failed" role="alert">
              <p>{t('The video could not load. Check your internet and try again.')}</p>
              <button type="button" className="button small" onClick={() => setFailedId(null)}>
                <Icon name="refresh" /> {t('Try again')}
              </button>
            </div>
          ) : (
            <video
              key={video.id}
              src={videoSrc(video.id)}
              poster={coverSrc(video.id)}
              controls
              autoPlay
              playsInline
              preload="metadata"
              onError={() => setFailedId(video.id)}
              aria-label={t(video.title)}
            />
          )}
          <Link href={`/videos/${next.id}`} className="button small watch-next">
            {t('Next: {title}', { title: t(next.title) })} <Icon name="arrowRight" />
          </Link>
        </div>
        <section aria-labelledby="more-videos" className="watch-more">
          <h2 id="more-videos" className="part">
            {t('More videos')}
          </h2>
          <div className="video-grid compact" role="list">
            {VIDEOS.map((v) => (
              <div role="listitem" key={v.id}>
                <VideoCard video={v} current={v.id === video.id} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
