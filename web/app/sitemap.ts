import type { MetadataRoute } from 'next';
import { getPages, getProducts } from '@/app/lib/api';
import { buildCollections, collectionPath, isIndexable } from '@/app/lib/collections';
import { currentOrigin } from '@/app/lib/seo';

function dateOrUndefined(value?: string): Date | undefined {
  const date = value ? new Date(value) : undefined;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

// Per-shop, same as robots.ts -- resolved through middleware.ts by whatever
// Host header this request arrived on, not a fixed platform-wide list.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = currentOrigin();
  const [products, pages] = await Promise.all([getProducts(), getPages()]);

  const latestProductChange = products
    .map((p) => dateOrUndefined(p.updatedAt))
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return [
    { url: origin, lastModified: latestProductChange, changeFrequency: 'daily', priority: 1 },
    // Category views (/?category=...) are filtered views of the home page, not pages of their own, so they are left out:
    // Search Console reported them as parameter URLs. The brand and model pages below are the clean, indexable landings.
    // Brand and model landing pages ("Nike sneakers", "Air Force 1 price in Kenya"); thin ones are noindex and left out.
    ...buildCollections(products).filter(isIndexable).map((c) => ({
      url: `${origin}${collectionPath(c)}`,
      lastModified: latestProductChange,
      changeFrequency: 'daily' as const,
      priority: 0.7,
    })),
    ...pages.map((p) => ({
      url: `${origin}/pages/${p.slug}`,
      lastModified: dateOrUndefined(p.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    })),
    ...products.map((p) => ({
      url: `${origin}/shop/${p.slug}`,
      lastModified: dateOrUndefined(p.updatedAt),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
  ];
}
