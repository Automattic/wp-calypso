import { __ } from '@wordpress/i18n';
import type { TermPricing } from '../../term-pricing/hooks/use-term-pricing';
import type { AgencyProduct, AgencyProductPromotion } from '@automattic/api-core';

export interface ProductPriceInfo {
	/** What the agency pays per term, after any introductory discount. */
	price: number;
	/** The regular per-term price, when an introductory discount applies. */
	regularPrice?: number;
	discountPercentage: number;
	/** "per year", "per month, billed yearly", ... */
	intervalLabel: string;
	/** Which term the product is actually billed on. */
	billingTerm: TermPricing;
	isFree: boolean;
}

export const isFreeProduct = ( product: AgencyProduct ) =>
	! product.monthly_price && ! product.yearly_price;

export const calculateDiscountPercentage = ( regularPrice: number, discountedPrice: number ) =>
	regularPrice <= 0 ? 0 : Math.round( ( ( regularPrice - discountedPrice ) / regularPrice ) * 100 );

// A product that lacks a product id for the selected term is billed on the other one.
export function getProductBillingTerm( product: AgencyProduct, term: TermPricing ): TermPricing {
	if ( term === 'monthly' && ! product.monthly_product_id ) {
		return 'yearly';
	}
	if ( term === 'yearly' && ! product.yearly_product_id ) {
		return 'monthly';
	}
	return term;
}

export function getTermAvailabilityNote(
	product: AgencyProduct,
	term: TermPricing
): string | undefined {
	if ( isFreeProduct( product ) ) {
		return undefined;
	}
	const billingTerm = getProductBillingTerm( product, term );
	if ( billingTerm === term ) {
		return undefined;
	}
	return billingTerm === 'yearly'
		? __( 'This product is not available for monthly billing. We will bill you yearly instead.' )
		: __( 'This product is not available for yearly billing. We will bill you monthly instead.' );
}

// Mirrors the classic dashboard's term pricing: the selected term's price with
// its introductory discount, or the other term's regular price converted when
// the product isn't sold on this term.
export function getProductPriceInfo(
	product: AgencyProduct,
	term: TermPricing,
	{ applyIntroductoryPrice = true }: { applyIntroductoryPrice?: boolean } = {}
): ProductPriceInfo {
	const billingTerm = getProductBillingTerm( product, term );
	const isFree = isFreeProduct( product );

	if ( billingTerm !== term ) {
		return billingTerm === 'yearly'
			? {
					price: ( product.yearly_price ?? 0 ) / 12,
					discountPercentage: 0,
					intervalLabel: __( 'per month, billed yearly' ),
					billingTerm,
					isFree,
				}
			: {
					price: ( product.monthly_price ?? 0 ) * 12,
					discountPercentage: 0,
					intervalLabel: __( 'per year, billed monthly' ),
					billingTerm,
					isFree,
				};
	}

	const regularPrice =
		term === 'yearly' ? ( product.yearly_price ?? 0 ) : ( product.monthly_price ?? 0 );
	const intervalLabel = term === 'yearly' ? __( 'per year' ) : __( 'per month' );
	const introductoryPrice =
		term === 'yearly' ? product.yearly_introductory_price : product.monthly_introductory_price;

	if ( applyIntroductoryPrice && introductoryPrice != null && introductoryPrice < regularPrice ) {
		return {
			price: introductoryPrice,
			regularPrice,
			discountPercentage: calculateDiscountPercentage( regularPrice, introductoryPrice ),
			intervalLabel,
			billingTerm,
			isFree,
		};
	}

	return { price: regularPrice, discountPercentage: 0, intervalLabel, billingTerm, isFree };
}

// The promotion on the term's product, unless it has already ended.
export function getActivePromotion(
	product: AgencyProduct,
	term: TermPricing,
	now = Date.now()
): AgencyProductPromotion | undefined {
	const promotion = term === 'yearly' ? product.yearly_promotion : product.monthly_promotion;
	if ( ! promotion || new Date( promotion.ends_at ).getTime() <= now ) {
		return undefined;
	}
	return promotion;
}

/** Whether a WordPress.com plan is priced by volume; Personal and Premium sell at one price per site. */
export const hasWpcomVolumeTiers = ( product: AgencyProduct ) =>
	!! ( product.tier_monthly_prices?.length || product.tier_yearly_prices?.length );

export interface WpcomTierPrice {
	units: number;
	/** The per-site price at this tier, with any active promotion applied. */
	pricePerUnit: number;
	/** The per-site price at this tier without the promotion. */
	regularPricePerUnit: number;
	/** Off the regular per-site price, volume and promotion discounts combined. */
	discountPercentage: number;
}

// The volume tiers for the term, with the single-site tier always first.
// While a promotion is active every tier, including a single site, sells at its promotional price.
export function getWpcomTierPrices( product: AgencyProduct, term: TermPricing ): WpcomTierPrice[] {
	const basePrice =
		term === 'yearly' ? ( product.yearly_price ?? 0 ) : ( product.monthly_price ?? 0 );
	const promotion = getActivePromotion( product, term );
	const tiers =
		( term === 'yearly' ? product.tier_yearly_prices : product.tier_monthly_prices ) ?? [];
	const toTierPrice = ( units: number, regularPricePerUnit: number, pricePerUnit: number ) => ( {
		units,
		pricePerUnit,
		regularPricePerUnit,
		discountPercentage: calculateDiscountPercentage( basePrice, pricePerUnit ),
	} );
	const options = tiers.map( ( tier ) =>
		toTierPrice(
			tier.units,
			tier.price,
			promotion ? ( tier.promotional_price ?? tier.price ) : tier.price
		)
	);
	if ( options[ 0 ]?.units !== 1 ) {
		options.unshift( toTierPrice( 1, basePrice, promotion?.price ?? basePrice ) );
	}
	return options;
}

export interface WpcomTierRange {
	/** The first site count of the range; picking the row selects it. */
	units: number;
	/** The last site count of the range; the top range has none. */
	lastUnits?: number;
	pricePerUnit: number;
	regularPricePerUnit: number;
	discountPercentage: number;
}

/** Groups the price ladder into rows of consecutive site counts at the same price. */
export function getWpcomTierRanges( tiers: WpcomTierPrice[] ): WpcomTierRange[] {
	const ranges: WpcomTierRange[] = [];
	[ ...tiers ]
		.sort( ( a, b ) => a.units - b.units )
		.forEach( ( tier ) => {
			const current = ranges[ ranges.length - 1 ];
			if (
				current &&
				current.pricePerUnit === tier.pricePerUnit &&
				current.regularPricePerUnit === tier.regularPricePerUnit
			) {
				return;
			}
			if ( current ) {
				current.lastUnits = tier.units - 1;
			}
			ranges.push( {
				units: tier.units,
				pricePerUnit: tier.pricePerUnit,
				regularPricePerUnit: tier.regularPricePerUnit,
				discountPercentage: tier.discountPercentage,
			} );
		} );
	return ranges;
}

export interface WpcomTieredPrice {
	/** The regular per-site price for the term. */
	basePricePerUnit: number;
	/** The per-site price at the reached volume tier, with any active promotion applied. */
	pricePerUnit: number;
	/** Regular price for the new sites only. */
	actualCost: number;
	/** Tiered price for the new sites only. */
	discountedCost: number;
	discountPercentage: number;
	promotion?: AgencyProductPromotion;
}

// Checkout takes the coupon off the line total and rounds down to the currency's smallest unit,
// so a total built from rounded per-site prices can come out a little lower.
export function applyPromotionToTotal(
	amount: number,
	discount: number,
	currency: string
): number {
	const precision =
		new Intl.NumberFormat( 'en-US', { style: 'currency', currency } ).resolvedOptions()
			.maximumFractionDigits ?? 2;
	const factor = 10 ** precision;
	return (
		Math.floor( Number( ( ( amount * ( 100 - discount ) * factor ) / 100 ).toFixed( 6 ) ) ) / factor
	);
}

// Mirrors the classic dashboard: sites the agency already owns count towards
// the volume tier, but only the new sites are charged.
export function getWpcomTieredPrice(
	product: AgencyProduct,
	quantity: number,
	term: TermPricing,
	ownedSites = 0
): WpcomTieredPrice {
	const basePricePerUnit =
		term === 'yearly' ? ( product.yearly_price ?? 0 ) : ( product.monthly_price ?? 0 );
	const tierQuantity = quantity + ownedSites;
	const tier = getWpcomTierPrices( product, term )
		.filter( ( candidate ) => candidate.units <= tierQuantity )
		.sort( ( a, b ) => b.units - a.units )[ 0 ];
	const pricePerUnit = tier?.pricePerUnit ?? basePricePerUnit;
	const promotion = getActivePromotion( product, term );
	const regularCost = ( tier?.regularPricePerUnit ?? basePricePerUnit ) * quantity;

	return {
		basePricePerUnit,
		pricePerUnit,
		actualCost: basePricePerUnit * quantity,
		discountedCost: promotion
			? applyPromotionToTotal( regularCost, promotion.discount, product.currency )
			: pricePerUnit * quantity,
		discountPercentage: calculateDiscountPercentage( basePricePerUnit, pricePerUnit ),
		promotion,
	};
}

export interface WpcomPlanPrice extends WpcomTieredPrice {
	/** Which term the plan is billed on. */
	billingTerm: TermPricing;
}

// The price of a WordPress.com plan for the new sites: by volume tier when the
// plan has tiers, else one price per site on the term the plan is sold on,
// with any introductory price or promotion on that term applied.
export function getWpcomPlanPrice(
	product: AgencyProduct,
	quantity: number,
	term: TermPricing,
	ownedSites = 0
): WpcomPlanPrice {
	if ( hasWpcomVolumeTiers( product ) ) {
		return { ...getWpcomTieredPrice( product, quantity, term, ownedSites ), billingTerm: term };
	}
	const { price, regularPrice, billingTerm } = getProductPriceInfo( product, term );
	const promotion = billingTerm === term ? getActivePromotion( product, term ) : undefined;
	const basePricePerUnit = regularPrice ?? price;
	const pricePerUnit = promotion?.price ?? price;
	return {
		basePricePerUnit,
		pricePerUnit,
		actualCost: basePricePerUnit * quantity,
		discountedCost: promotion
			? applyPromotionToTotal( price * quantity, promotion.discount, product.currency )
			: pricePerUnit * quantity,
		discountPercentage: calculateDiscountPercentage( basePricePerUnit, pricePerUnit ),
		promotion,
		billingTerm,
	};
}

export const getTermSuffix = ( term: TermPricing, short = true ) => {
	if ( term === 'yearly' ) {
		return short ? __( '/yr' ) : __( '/year' );
	}
	return short ? __( '/mo' ) : __( '/month' );
};
