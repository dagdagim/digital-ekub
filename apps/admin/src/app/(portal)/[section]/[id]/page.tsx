import { notFound } from 'next/navigation';
import { SectionPage } from '@/components/SectionPage';
import { section } from '@/lib/sections';

export default async function Page({ params }: { params: Promise<{ section: string; id: string }> }) {
  const { section: key, id } = await params;
  const s = section(key);
  if (!s?.detail) notFound();
  return <SectionPage sectionKey={key} id={decodeURIComponent(id)} />;
}
