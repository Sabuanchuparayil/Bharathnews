import { notFound } from 'next/navigation';
import KidsPiece from '@/views/KidsPiece';
import { getPublishedKidsSubmissionBySlug } from '@/services/kids-server';
import { siteMetadata } from '@/lib/metadata';
import { kidsPublicPath } from '@/lib/kids-fields';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const piece = await getPublishedKidsSubmissionBySlug(slug);
  if (!piece) notFound();
  return siteMetadata({
    title: piece.title,
    description: piece.description || `${piece.childFirstName}'s ${piece.workType} on Kids Corner`,
    path: kidsPublicPath(piece.slug),
    image: piece.imageUrl || undefined,
    type: 'article',
  });
}

export default async function KidsPiecePage({ params }) {
  const { slug } = await params;
  const piece = await getPublishedKidsSubmissionBySlug(slug);
  if (!piece) notFound();
  return <KidsPiece piece={piece} />;
}