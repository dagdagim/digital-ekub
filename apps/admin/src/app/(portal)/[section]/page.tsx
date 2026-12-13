import { notFound } from 'next/navigation';
import { SectionPage } from '@/components/SectionPage';
import { section } from '@/lib/sections';

export default async function Page({ params }: { params: Promise<{ section: string }> }) {
  const { section: key } = await params;
  if (!section(key)) notFound();
  return <SectionPage sectionKey={key} />;
}
