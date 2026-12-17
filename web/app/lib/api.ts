import { headers } from 'next/headers';

/**
 * Server-side fetch helper that forwards x-shop-id, set by middleware.ts
 * from the incoming domain. Every server component that reads storefront
 * data goes through this rather than calling fetch() directly, so the
 * tenant-scoping header is never accidentally dropped.
 */
export async function shopFetch(path: string, init: RequestInit = {}) {
  const shopId = headers().get('x-shop-id');
  const apiBase = (process.env.INTERNAL_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3200').replace(/\/$/, '');

  return fetch(`${apiBase}${path}`, {
    ...init,
    headers: {
      ...(shopId ? { 'x-shop-id': shopId } : {}),
      ...(init.headers || {}),
    },
    cache: 'no-store',
  });
}

export type ShopTheme = {
  primaryColor: string;
  accentColor: string;
  logoUrl: string | null;
  heroImageUrl: string | null;
  /** Hero copy; null means "use the storefront's default wording". */
  heroEyebrow?: string | null;
  heroHeadline?: string | null;
  heroSubtitle?: string | null;
  heroButtonLabel?: string | null;
  fontPairing: string;
  layoutPreset: string;
  /** The overall look (classic, maison, noir). Absent on an API that predates styles, which means classic. */
  stylePreset?: string;
};

export type ShopVariant = {
  id: string;
  sku: string;
  name: string;
  size: string | null;
  /** Named options of this variant ({ storage: "128GB", colour: "Black" }); empty for a plain sized product. */
  attributes?: Record<string, string> | null;
  priceKes: string;
  wasPriceKes: string | null;
  stockOnHand: number;
};

/** One kind of choice on a product page, with its values in the order the shop entered them. */
export type OptionGroup = { key: string; label: string; values: string[] };
export type ProductSpec = { label: string; value: string };

export type ShopProduct = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  /** Optional search/link-preview overrides; fall back to name/description when null. */
  seoTitle?: string | null;
  seoDescription?: string | null;
  brand: string | null;
  imageUrls: string[];
  /** When the product last changed (the sitemap's lastmod). */
  updatedAt?: string;
  variants: ShopVariant[];
  category: { id: string; name: string; slug: string } | null;
  /** Specification rows ("Screen", "6.1 inch") shown as a table on the product page. */
  specs?: ProductSpec[] | null;
  /** Single-product response only: the choices to render. Empty means the plain size picker. */
  optionGroups?: OptionGroup[];
  /** Which kind of product this is (devices, watches, clothes...), from its category. */
  section?: string | null;
  /** Only present on the single-product response (getProduct), never on a
   * list response -- "you might also like" doesn't make sense for a related
   * product itself, so the backend doesn't recurse into its own relateds. */
  related?: ShopProduct[];
};

/** Headers that pin a request to a specific shop, for callers that resolved one themselves (see resolveShopIdForHost) because middleware didn't. */
function forShop(shopId?: string): RequestInit {
  return shopId ? { headers: { 'x-shop-id': shopId } } : {};
}

/**
 * The shop a Host header belongs to, or null. middleware.ts does this for
 * every storefront request, but skips /portal and /admin -- so a 404 under
 * those paths on a shop's own domain has no x-shop-id and uses this to find
 * the shop it should still send the visitor back to.
 */
export async function resolveShopIdForHost(host: string): Promise<string | null> {
  const apiBase = (process.env.INTERNAL_API_BASE_URL || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3200').replace(/\/$/, '');
  try {
    const res = await fetch(`${apiBase}/resolve-shop/${encodeURIComponent(host)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).id ?? null;
  } catch {
    return null;
  }
}

export async function getTheme(shopId?: string): Promise<ShopTheme> {
  const res = await shopFetch('/shop/theme', forShop(shopId));
  return res.json();
}

export type ProductListQuery = {
  category?: string;
  brand?: string;
  size?: string;
  search?: string;
  minPrice?: string;
  maxPrice?: string;
  sort?: string;
};

export async function getProducts(query: ProductListQuery = {}): Promise<ShopProduct[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  const res = await shopFetch(`/shop/products${qs ? `?${qs}` : ''}`);
  if (!res.ok) return [];
  return res.json();
}

export type ShopCategory = { id: string; name: string; slug: string };

export async function getCategories(shopId?: string): Promise<ShopCategory[]> {
  const res = await shopFetch('/shop/categories', forShop(shopId));
  if (!res.ok) return [];
  return res.json();
}

export type ShopFilters = { brands: string[]; sizes: string[] };

export async function getFilters(): Promise<ShopFilters> {
  const res = await shopFetch('/shop/filters');
  if (!res.ok) return { brands: [], sizes: [] };
  return res.json();
}

export async function getProduct(slug: string): Promise<ShopProduct | null> {
  const res = await shopFetch(`/shop/products/${slug}`);
  if (!res.ok) return null;
  return res.json();
}

export type ShopInfo = {
  name: string; whatsappNumber: string | null; currency: string;
  /** Flat delivery charge and the order amount (after any discount) at which it is waived. Display only -- checkout recomputes. */
  deliveryFeeKes?: number; freeDeliveryOverKes?: number | null;
  /** Whether checkout takes payment online. When false, "Place order" sends the order to the shop, which confirms it and arranges payment. */
  onlinePayments?: boolean;
  // Storefront copy the merchant controls; null/absent means "don't render it".
  tagline?: string | null; announcement?: string | null; seoTitle?: string | null; seoDescription?: string | null;
  contactEmail?: string | null; contactPhone?: string | null; address?: string | null; openingHours?: string | null;
  instagramUrl?: string | null; facebookUrl?: string | null; tiktokUrl?: string | null; xUrl?: string | null;
  // Customer asks in the footer (each optional): rate us on Google, join the WhatsApp group.
  googleReviewsUrl?: string | null; googleRating?: string | null; googleReviewCount?: string | null; whatsappGroupUrl?: string | null;
  // Google tracking this shop has set up (both optional).
  ga4MeasurementId?: string | null; searchConsoleVerification?: string | null;
  // Ad pixels the shop has set up (Meta, TikTok, X); each optional.
  metaPixelId?: string | null; tiktokPixelId?: string | null; xPixelId?: string | null;
};

export type ShopPageLink = { slug: string; title: string; showInFooter: boolean; updatedAt: string };
export type ShopPageContent = { slug: string; title: string; body: string; updatedAt: string };

/** Published content pages (About, Delivery & returns, ...). Empty on any failure: a footer without them beats a broken page. */
export async function getPages(shopId?: string): Promise<ShopPageLink[]> {
  try {
    const res = await shopFetch('/shop/pages', forShop(shopId));
    return res.ok ? res.json() : [];
  } catch {
    return [];
  }
}

export async function getPage(slug: string): Promise<ShopPageContent | null> {
  const res = await shopFetch(`/shop/pages/${encodeURIComponent(slug)}`);
  return res.ok ? res.json() : null;
}

export async function getShopInfo(shopId?: string): Promise<ShopInfo> {
  const res = await shopFetch('/shop/info', forShop(shopId));
  return res.json();
}
