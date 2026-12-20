import { notFound } from 'next/navigation';
import AuthorProfile from '@/views/AuthorProfile';
import { siteMetadata, safeJsonLd } from '@/lib/metadata';
import { SITE_URL } from '@/lib/site-url';
import { getStaffBySlug, listArticlesByAuthorSlug, toPublicStaffProfile } from '@/lib/staff-profiles';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const profile = await getStaffBySlug(slug);
    if (!profile || profile.isActive === false) {
      return siteMetadata({ title: 'Author', path: `/authors/${slug}` });
    }
    return siteMetadata({
      title: `${profile.displayName} · ${profile.title || 'Reporter'}`,
      description: profile.bio || `${profile.displayName} writes for The Bharath News.`,
      path: `/authors/${profile.slug}`,
      image: profile.photoURL || undefined,
    });
  } catch {
    return siteMetadata({ title: 'Author', path: `/authors/${slug}` });
  }
}

export default async function AuthorPage({ params }) {
  const { slug } = await params;
  const profile = await getStaffBySlug(slug).catch(() => null);
  if (!profile || profile.isActive === false) notFound();
  const initialProfile = toPublicStaffProfile(profile);
  const initialArticles = await listArticlesByAuthorSlug(slug, { limit: 24 });

  const profileLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Person',
      name: initialProfile.displayName,
      url: `${SITE_URL}/authors/${initialProfile.slug}`,
      ...(initialProfile.photoURL ? { image: initialProfile.photoURL } : {}),
      ...(initialProfile.title ? { jobTitle: initialProfile.title } : {}),
      worksFor: { '@type': 'NewsMediaOrganization', name: 'The Bharath News' },
      ...(initialProfile.socialLinks && Object.values(initialProfile.socialLinks).filter(Boolean).length
        ? { sameAs: Object.values(initialProfile.socialLinks).filter(Boolean) }
        : {}),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(profileLd) }}
      />
      <AuthorProfile
        slug={slug}
        initialProfile={initialProfile}
        initialArticles={initialArticles}
      />
    </>
  );
}