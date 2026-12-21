import { formatCurrency } from '@automattic/number-formatters';
import {
	calculateDiscountPercentage,
	fromVariantPriceData,
	getPlanPriceForDuration,
} from '@automattic/plans-grid-next';
import type { WPCOMProductVariant } from '../../item-variation-picker';

/** A price on a card: whole amounts without cents ("€4", "€3.25"). */
export function formatPrice( amountInteger: number, currency: string ) {
	return formatCurrency( amountInteger, currency, { isSmallestUnit: true, stripZeros: true } );
}

/** A total, always with cents ("€48.00") totals and Pay show them. */
export function formatTotal( amountInteger: number, currency: string ) {
	return formatCurrency( amountInteger, currency, { isSmallestUnit: true } );
}

/**
 * The price a term costs per month, as today's term picker shows it. A
 * one-month introductory offer is priced over that month.
 */
export function getMonthlyPrice( variant: WPCOMProductVariant ) {
	const months =
		variant.introductoryTerm === 'month'
			? variant.introductoryInterval || 1
			: variant.termIntervalInMonths || 1;
	return Math.round( variant.priceInteger / months );
}

/**
 * The saving against `compareTo` over the variant's own term, worked out as
 * today's term picker does it ("Save 55%").
 */
export function getSavingPercent( variant: WPCOMProductVariant, compareTo?: WPCOMProductVariant ) {
	if ( ! compareTo || compareTo.productId === variant.productId ) {
		return 0;
	}
	const variantInfo = fromVariantPriceData( variant );
	const compareToInfo = fromVariantPriceData( compareTo );
	return (
		calculateDiscountPercentage(
			getPlanPriceForDuration( compareToInfo, variantInfo.termMonths ),
			getPlanPriceForDuration( variantInfo, variantInfo.termMonths )
		) ?? 0
	);
}

/** What a term renews at: its price before any first-term discount. */
export function getRenewalPrice( variant: WPCOMProductVariant ) {
	return variant.priceBeforeDiscounts;
}

/**
 * What a domain registration length costs today, as the cart prices it: the
 * length's price, less one year's when it's the plan's domain. The plan's free
 * year doesn't apply to a 100-year registration, which has its own price.
 */
export function getDomainLengthDueToday(
	variant: WPCOMProductVariant,
	variants: WPCOMProductVariant[],
	isPlanDomain: boolean
) {
	const oneYear = variants.find( ( option ) => option.termIntervalInMonths === 12 );
	if ( ! isPlanDomain || ! oneYear || variant.termIntervalInMonths > 120 ) {
		return variant.priceInteger;
	}
	return Math.max( 0, variant.priceInteger - oneYear.priceInteger );
}
