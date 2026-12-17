import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, IsUrl, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';
import {
  cleanGa4Id, cleanMetaPixelId, cleanSearchConsoleCode, cleanTikTokPixelId, cleanXPixelId,
  GA4_ID_PATTERN, META_PIXEL_PATTERN, SEARCH_CONSOLE_PATTERN, TIKTOK_PIXEL_PATTERN, X_PIXEL_PATTERN,
} from '../common/tracking-ids';

// "" and null both mean "clear this field"; undefined means "leave it alone".
// Everything optional below uses this so an emptied input in the portal form
// actually removes the value rather than being rejected by the validators.
const present = (_: unknown, v: unknown) => v !== '' && v !== null;

const HTTP_URL = { protocols: ['http', 'https'], require_protocol: true, require_tld: false };

import { FONT_PAIRING_KEYS, LAYOUT_PRESET_KEYS, STYLE_PRESET_KEYS } from './theme-options';
export { FONT_PAIRING_KEYS, LAYOUT_PRESET_KEYS, STYLE_PRESET_KEYS };

/** What a shop owner edits under "Store info" -- the words and links around the catalogue. */
export class UpdateStorefrontDto {
  // Required when present: a shop with no name has nothing to put in the header.
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) tagline?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(160) announcement?: string | null;
  // About 60 characters show in search results; 70 leaves room for a shop that wants a little more.
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(70) seoTitle?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) seoDescription?: string | null;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsEmail() @MaxLength(120) contactEmail?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) contactPhone?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) address?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) openingHours?: string | null;
  // http(s) only: these become <a href> on every page of the storefront, so a
  // javascript: URL here would be stored XSS.
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(300) instagramUrl?: string | null;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(300) facebookUrl?: string | null;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(300) tiktokUrl?: string | null;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(300) xUrl?: string | null;

  // Customer asks in the footer. Links are https only (they become <a href> on every page); the
  // WhatsApp one must be a group invite, so it cannot point anywhere else by mistake.
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(300) googleReviewsUrl?: string | null;
  @ApiPropertyOptional()
  @ValidateIf(present) @IsOptional()
  @Matches(/^([0-4](\.\d)?|5(\.0)?)$/, { message: 'googleRating must be a number from 0 to 5, such as 4.8' })
  googleRating?: string | null;
  @ApiPropertyOptional()
  @ValidateIf(present) @IsOptional()
  @Matches(/^\d{1,6}$/, { message: 'googleReviewCount must be a whole number' })
  googleReviewCount?: string | null;
  @ApiPropertyOptional()
  @ValidateIf(present) @IsOptional()
  @Matches(/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]+(\?\S*)?$/, { message: 'whatsappGroupUrl must be a WhatsApp group invite link (https://chat.whatsapp.com/...)' })
  @MaxLength(300)
  whatsappGroupUrl?: string | null;

  // Google Analytics 4 Measurement ID (G-XXXXXXXXXX). Cleaned (trim, upper-case) before it is checked.
  @ApiPropertyOptional()
  @Transform(({ value }) => (typeof value === 'string' ? cleanGa4Id(value) : value))
  @ValidateIf(present) @IsOptional()
  @Matches(GA4_ID_PATTERN, { message: 'ga4MeasurementId must look like G-XXXXXXXXXX (from Google Analytics > Admin > Data streams)' })
  ga4MeasurementId?: string | null;

  // Search Console verification: the code, or the whole <meta> tag Google shows (the code is pulled out).
  @ApiPropertyOptional()
  @Transform(({ value }) => (typeof value === 'string' ? cleanSearchConsoleCode(value) : value))
  @ValidateIf(present) @IsOptional()
  @Matches(SEARCH_CONSOLE_PATTERN, { message: 'searchConsoleVerification must be the code from the Search Console HTML tag method' })
  searchConsoleVerification?: string | null;

  // Ad pixels: each is injected into an inline script on the storefront, so only the exact shape
  // each platform issues is accepted (cleaned first: trimmed, and case-folded where the platform is).
  @ApiPropertyOptional()
  @Transform(({ value }) => (typeof value === 'string' ? cleanMetaPixelId(value) : value))
  @ValidateIf(present) @IsOptional()
  @Matches(META_PIXEL_PATTERN, { message: 'metaPixelId must be the numeric Pixel ID from Meta Events Manager' })
  metaPixelId?: string | null;

  @ApiPropertyOptional()
  @Transform(({ value }) => (typeof value === 'string' ? cleanTikTokPixelId(value) : value))
  @ValidateIf(present) @IsOptional()
  @Matches(TIKTOK_PIXEL_PATTERN, { message: 'tiktokPixelId must be the Pixel ID from TikTok Events Manager (letters and digits)' })
  tiktokPixelId?: string | null;

  @ApiPropertyOptional()
  @Transform(({ value }) => (typeof value === 'string' ? cleanXPixelId(value) : value))
  @ValidateIf(present) @IsOptional()
  @Matches(X_PIXEL_PATTERN, { message: 'xPixelId must be the short Pixel ID from X Ads (letters and digits, e.g. o1abc)' })
  xPixelId?: string | null;
}

const HEX = { regex: /^#[0-9a-fA-F]{6}$/, message: 'must be a 6-digit hex color like #2438a8' };

/**
 * The theme body, spelled out. It used to be an untyped Record passed straight
 * to Prisma, so a request could also set shopId/id on the theme row.
 */
export class UpdateThemeDto {
  // Hex-only: injected as raw CSS by the storefront's theme injector.
  @ApiPropertyOptional() @IsOptional() @Matches(HEX.regex, { message: `primaryColor ${HEX.message}` }) primaryColor?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HEX.regex, { message: `accentColor ${HEX.message}` }) accentColor?: string;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(500) logoUrl?: string | null;
  @ApiPropertyOptional() @ValidateIf(present) @IsOptional() @IsUrl(HTTP_URL) @MaxLength(500) heroImageUrl?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) heroEyebrow?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) heroHeadline?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) heroSubtitle?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) heroButtonLabel?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsIn(FONT_PAIRING_KEYS) fontPairing?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(LAYOUT_PRESET_KEYS) layoutPreset?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(STYLE_PRESET_KEYS) stylePreset?: string;
}
