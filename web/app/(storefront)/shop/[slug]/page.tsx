import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getProduct, getProducts, getShopInfo } from '@/app/lib/api';
import { brandPageFor, buildCollections, collectionPath } from '@/app/lib/collections';
import { currentOrigin, OG_IMAGE_SIZE } from '@/app/lib/seo';
import { productMetaDescription } from '@/app/lib/product-description';
import { breadcrumbJsonLd, JsonLd } from '@/app/lib/structured-data';
import { ProductClient } from './product-client';

/** schema.org's three condition values, from whatever the shop typed ("Brand new", "Refurbished", "Ex-UK"); undefined when it did not say. */
function itemCondition(text: string | undefined): string | undefined {
  const raw = (text ?? '').trim().toLowerCase();
  if (!raw) return undefined;
  if (/^(brand )?new|sealed|boxed/.test(raw)) return 'https://schema.org/NewCondition';
  if (/refurb|renew|reconditioned|certified/.test(raw)) return 'https://schema.org/RefurbishedCondition';
  if (/used|second|pre-?owned|ex-?uk|open box/.test(raw)) return 'https://schema.org/UsedCondition';
  return undefined;
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const [product, shopInfo] = await Promise.all([getProduct(params.slug), getShopInfo()]);
  if (!product) return {};
  const origin = currentOrigin();
  const url = `${origin}/shop/${product.slug}`;

  // Price up front: in a chat preview the title and the first line of the
  // description are all that shows, and "how much" is what people ask.
  const prices = product.variants.map((v) => Number(v.priceKes)).filter((n) => n > 0);
  const priceLine = prices.length ? `${shopInfo.currency} ${Math.min(...prices).toLocaleString('en-US')}` : '';
  // The product's text, sizes, price and stock in one sentence or two, under 155 characters and never cut mid-word.
  const description = productMetaDescription(product, shopInfo);

  return {
    title: product.seoTitle ? product.seoTitle : `${product.name} | ${shopInfo.name}`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      siteName: shopInfo.name,
      title: priceLine ? `${product.name} - ${priceLine}` : product.name,
      description,
      url,
      // /og/product/<slug> serves the first photo recomposed to a small 1200x630
      // JPEG (see app/lib/og-image.ts) rather than the raw, often portrait,
      // multi-hundred-KB upload.
      images: product.imageUrls?.[0]
        ? [{ url: `${origin}/og/product/${product.slug}`, ...OG_IMAGE_SIZE, alt: product.name, type: 'image/jpeg' }]
        : [],
    },
  };
}

// Google's Product structured data -- price/availability/brand in a form
// search results can actually render (a price snippet, an "in stock"
// badge), not just crawlable body text. Built from the same fields the page
// itself already renders (ProductClient), so it can never drift out of
// sync with what a shopper actually sees.
function productJsonLd(product: NonNullable<Awaited<ReturnType<typeof getProduct>>>, shopInfo: { name: string; currency: string }, origin: string) {
  // Google treats a Product with no offers (and no reviews or ratings) as a critical error and drops the page from
  // product results (Search Console: 'Either "offers", "review", or "aggregateRating" should be specified').
  // The shop has no product reviews -- googleRating is the shop's own Google profile score, not this product's,
  // so it must never stand in -- which leaves the offer as the one thing that makes the markup valid. A product
  // with no active, priced variant has nothing to offer, so it gets no Product markup at all; the breadcrumb stays.
  const priced = product.variants.filter((v) => Number(v.priceKes) > 0);
  if (!priced.length) return null;
  // The offer is the cheapest one that can be had today (a refurbished phone out of stock should not be what search results
  // show as "in stock"); when nothing is on the shelf, the cheapest overall.
  const inStock = priced.some((v) => v.stockOnHand > 0);
  const offerable = inStock ? priced.filter((v) => v.stockOnHand > 0) : priced;
  const cheapestVariant = offerable.reduce((min, v) => (Number(v.priceKes) < Number(min.priceKes) ? v : min), offerable[0]);
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${origin}/shop/${product.slug}#product`,
    name: product.name,
    sku: cheapestVariant.sku || undefined,
    // Google's merchant listings want a product identifier (gtin, mpn or brand). The shop has no
    // barcodes, so the variant's SKU goes in as the mpn -- the same value the product feed sends.
    mpn: cheapestVariant.sku || undefined,
    description: product.description || undefined,
    image: product.imageUrls,
    category: product.category?.name || undefined,
    // The specification table, in a form search engines read: "Screen: 6.1 inch".
    additionalProperty: product.specs?.length
      ? product.specs.map((row) => ({ '@type': 'PropertyValue', name: row.label, value: row.value }))
      : undefined,
    // A product with no brand set falls back to the shop's own name, as the product feed already does,
    // so the page and the feed tell Google the same thing.
    brand: { '@type': 'Brand', name: product.brand || shopInfo.name },
    offers: {
      '@type': 'Offer',
      url: `${origin}/shop/${product.slug}`,
      priceCurrency: shopInfo.currency,
      price: Number(cheapestVariant.priceKes),
      itemCondition: itemCondition(cheapestVariant.attributes?.condition),
      // Nothing on the shelf is still orderable: the page says "Available to Order" with a lead time, which schema.org calls
      // BackOrder. OutOfStock told Google the opposite of what the shopper sees.
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/BackOrder',
      seller: { '@type': 'Organization', name: shopInfo.name },
    },
  };
}

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const [product, shopInfo] = await Promise.all([getProduct(params.slug), getShopInfo()]);
  if (!product) notFound();
  const origin = currentOrigin();
  const brandCollection = product.brand ? brandPageFor(product.brand, buildCollections(await getProducts())) : undefined;
  // Home > Category > Product: shown under the title in search results.
  const trail = [
    { name: shopInfo.name, url: origin },
    ...(product.category ? [{ name: product.category.name, url: `${origin}/?category=${product.category.slug}` }] : []),
    { name: product.name, url: `${origin}/shop/${product.slug}` },
  ];
  return (
    <>
      <JsonLd data={productJsonLd(product, shopInfo, origin)} />
      <JsonLd data={breadcrumbJsonLd(trail)} />
      <ProductClient
        product={product}
        shopInfo={shopInfo}
        brandPage={brandCollection ? { href: collectionPath(brandCollection), label: `More ${brandCollection.name} ${brandCollection.noun}` } : undefined}
      />
    </>
  );
}
