import type { ShopProduct } from './api';

/** Search results show about 155 characters of a description; past that Google cuts it, often mid-word. */
export const DESCRIPTION_LIMIT = 155;

function sentenceOf(text: string | null | undefined): string | null {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  const first = clean.match(/^.*?[.!?](\s|$)/)?.[0].trim() ?? clean;
  return /[.!?]$/.test(first) ? first : `${first}.`;
}

/** "EUR 40-45" for a run of numeric sizes, otherwise the sizes listed in order; null when there are none. */
export function sizesLabel(sizes: string[]): string | null {
  const unique = Array.from(new Set(sizes.map((s) => s.trim()).filter(Boolean)));
  if (!unique.length) return null;
  const parsed = unique.map((s) => s.match(/^([A-Za-z ]*?)\s*(\d+(?:\.\d+)?)$/));
  if (unique.length > 1 && parsed.every(Boolean)) {
    const prefix = parsed[0]![1].trim();
    if (parsed.every((m) => m![1].trim() === prefix)) {
      const nums = parsed.map((m) => Number(m![2])).sort((a, b) => a - b);
      return `${prefix ? `${prefix} ` : ''}${nums[0]}-${nums[nums.length - 1]}`;
    }
  }
  return unique.join(', ');
}

/** Cuts at a word end, with no ellipsis, so the description never stops mid-word. */
function fit(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,;:-]+$/, '');
}

/**
 * A product page's meta description, built from what the page shows: the product's own text, its sizes, its price and
 * whether it is on the shelf or made to order. A description the merchant wrote for search wins, cut to fit.
 *
 * Before: "KES 4,200 - Nike Shox Red at Nairobi Gents." Now: "Nike Shox Red sneakers by Nike for KES 4,200 at Nairobi Gents.
 * Sizes EUR 40-45, in stock. Delivery across Kenya."
 */
export function productMetaDescription(product: ShopProduct, shop: { name: string; currency: string }): string {
  if (product.seoDescription?.trim()) return fit(product.seoDescription.replace(/\s+/g, ' ').trim(), DESCRIPTION_LIMIT);

  const priced = product.variants.filter((v) => Number(v.priceKes) > 0);
  const min = priced.length ? Math.min(...priced.map((v) => Number(v.priceKes))) : 0;
  const price = min ? `${shop.currency} ${min.toLocaleString('en-US')}` : null;
  const kind = product.category?.name ? ` ${product.category.name.toLowerCase()}` : '';
  const name = product.name.replace(/\s+/g, ' ').trim();
  const byBrand = product.brand && !name.toLowerCase().includes(product.brand.toLowerCase()) ? ` by ${product.brand}` : '';
  const lead = `${name}${kind}${byBrand}${price ? ` for ${price}` : ''} at ${shop.name}.`;

  const sizes = sizesLabel(priced.map((v) => v.size ?? '').filter(Boolean));
  const inStock = priced.some((v) => v.stockOnHand > 0);
  const stock = priced.length ? (inStock ? 'in stock' : 'available to order') : null;
  const sizeLine = sizes ? `Sizes ${sizes}${stock ? `, ${stock}` : ''}.` : stock ? `${stock[0].toUpperCase()}${stock.slice(1)}.` : null;

  // Most important first; each later part is added only if the whole still fits.
  const parts = [lead, sentenceOf(product.description), sizeLine, 'Delivery across Kenya.'].filter((p): p is string => Boolean(p));
  let out = fit(parts[0], DESCRIPTION_LIMIT);
  for (const part of parts.slice(1)) {
    if (`${out} ${part}`.length <= DESCRIPTION_LIMIT) out = `${out} ${part}`;
  }
  return out;
}
