import { BrandLoader } from '@digital-ekub/web-kit/ui';

/** Shown while a page's code loads. */
export default function Loading() {
  return (
    <div className="route-loading">
      <BrandLoader />
    </div>
  );
}
