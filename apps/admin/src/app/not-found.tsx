import Link from 'next/link';
import { BrandMark } from '@digital-ekub/web-kit/ui';

export default function NotFound() {
  return (
    <main className="splash">
      <BrandMark />
      <h1>Page not found</h1>
      <p>The record or section may have moved, or your link is incomplete.</p>
      <Link href="/" className="button primary">
        Back to the dashboard
      </Link>
    </main>
  );
}
