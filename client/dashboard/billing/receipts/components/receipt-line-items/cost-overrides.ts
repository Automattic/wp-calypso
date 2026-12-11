import { __, sprintf } from '@wordpress/i18n';
import { doesIntroductoryOfferHaveDifferentTermLengthThanProduct } from '../../utils';
import type { ReceiptItem, ReceiptItemCostOverride } from '@automattic/api-core';

interface IntroductoryOfferTerms {
	enabled: boolean;
	interval_unit: string;
	interval_count: number;
	transition_after_renewal_count: number;
}

interface LineItemCostOverrideForDisplay {
	humanReadableReason: string;
	overrideCode: string;
	/**
	 * The amount saved by this cost override in the currency's smallest unit.
	 * If not set, a number will not be displayed.
	 */
	discountAmount?: number;
}

function isUserVisibleCostOverride( costOverride: {
	does_override_original_cost: boolean;
	override_code: string;
} ): boolean {
	if ( costOverride.does_override_original_cost ) {
		// We won't display original cost overrides since they are
		// included in the original cost that's being displayed. They
		// are not discounts.
		return false;
	}
	return true;
}

export function filterCostOverridesForReceiptItem(
	item: ReceiptItem
): LineItemCostOverrideForDisplay[] {
	return item.cost_overrides
		.filter( ( costOverride ) => isUserVisibleCostOverride( costOverride ) )
		.map( ( costOverride ) => makeIntroductoryOfferCostOverrideUnique( costOverride, item ) )
		.map( ( costOverride ) => {
			if (
				doesIntroductoryOfferHaveDifferentTermLengthThanProduct(
					item.cost_overrides,
					item.introductory_offer_terms,
					item.months_per_renewal_interval
				)
			) {
				return {
					humanReadableReason: costOverride.human_readable_reason,
					overrideCode: costOverride.override_code,
				};
			}
			return {
				humanReadableReason: costOverride.human_readable_reason,
				overrideCode: costOverride.override_code,
				discountAmount: costOverride.old_price_integer - costOverride.new_price_integer,
			};
		} );
}

function makeIntroductoryOfferCostOverrideUnique(
	costOverride: ReceiptItemCostOverride,
	product: ReceiptItem
): ReceiptItemCostOverride {
	if ( 'introductory-offer' === costOverride.override_code && product.introductory_offer_terms ) {
		return {
			...costOverride,
			human_readable_reason: getDiscountReasonForIntroductoryOffer(
				product,
				product.introductory_offer_terms,
				true,
				costOverride.new_price_integer > costOverride.old_price_integer
			),
		};
	}
	return costOverride;
}

function getIntroductoryOfferIntervalDisplay( {
	intervalUnit,
	intervalCount,
	isFreeTrial,
	isPriceIncrease,
	context,
	remainingRenewalsUsingOffer = 0,
}: {
	intervalUnit: string;
	intervalCount: number;
	isFreeTrial: boolean;
	isPriceIncrease: boolean;
	context: string;
	remainingRenewalsUsingOffer: number;
} ): string {
	let text: string = isPriceIncrease
		? __( 'First billing period' )
		: __( 'Discount for first period' );

	if ( isFreeTrial ) {
		if ( intervalUnit === 'month' ) {
			if ( intervalCount === 1 ) {
				text = __( 'First month free' );
			} else {
				text = sprintf(
					/* translators: %d: number of months */
					__( 'First %d months free' ),
					intervalCount
				);
			}
		}
		if ( intervalUnit === 'year' ) {
			if ( intervalCount === 1 ) {
				text = __( 'First year free' );
			} else {
				text = sprintf(
					/* translators: %d: number of years */
					__( 'First %d years free' ),
					intervalCount
				);
			}
		}
	} else {
		if ( intervalUnit === 'month' ) {
			if ( intervalCount === 1 ) {
				text = isPriceIncrease ? __( 'Price for first month' ) : __( 'Discount for first month' );
			} else {
				text = isPriceIncrease
					? sprintf(
							/* translators: %d: number of months */
							__( 'Price for first %d months' ),
							intervalCount
						)
					: sprintf(
							/* translators: %d: number of months */
							__( 'Discount for first %d months' ),
							intervalCount
						);
			}
		}
		if ( intervalUnit === 'year' ) {
			if ( intervalCount === 1 ) {
				text = isPriceIncrease ? __( 'Price for first year' ) : __( 'Discount for first year' );
			} else {
				text = isPriceIncrease
					? sprintf(
							/* translators: %d: number of years */
							__( 'Price for first %d years' ),
							intervalCount
						)
					: sprintf(
							/* translators: %d: number of years */
							__( 'Discount for first %d years' ),
							intervalCount
						);
			}
		}
	}

	if ( remainingRenewalsUsingOffer > 0 ) {
		text += ' - ';
		if ( context === 'checkout' ) {
			if ( remainingRenewalsUsingOffer === 1 ) {
				text += isPriceIncrease
					? __( 'Applies for one renewal' )
					: __( 'The first renewal is also discounted.' );
			} else if ( isPriceIncrease ) {
				text += sprintf(
					/* translators: %d: number of renewals */
					__( 'Applies for %d renewals' ),
					remainingRenewalsUsingOffer
				);
			} else {
				text +=
					remainingRenewalsUsingOffer === 1
						? __( 'The first renewal is also discounted.' )
						: sprintf(
								/* translators: %d: number of renewals */
								__( 'The first %d renewals are also discounted.' ),
								remainingRenewalsUsingOffer
							);
			}
		} else if ( isPriceIncrease ) {
			text +=
				remainingRenewalsUsingOffer === 1
					? __( 'Applies for 1 renewal' )
					: sprintf(
							/* translators: %d: number of renewals */
							__( 'Applies for %d renewals' ),
							remainingRenewalsUsingOffer
						);
		} else {
			text +=
				remainingRenewalsUsingOffer === 1
					? __( '1 discounted renewal remaining.' )
					: sprintf(
							/* translators: %d: number of renewals */
							__( '%d discounted renewals remaining.' ),
							remainingRenewalsUsingOffer
						);
		}
	}

	return text;
}

function getDiscountReasonForIntroductoryOffer(
	product: ReceiptItem,
	terms: IntroductoryOfferTerms,
	allowFreeText: boolean,
	isPriceIncrease: boolean
): string {
	return getIntroductoryOfferIntervalDisplay( {
		intervalUnit: terms.interval_unit,
		intervalCount: terms.interval_count,
		isFreeTrial: product.amount_integer === 0 && allowFreeText,
		isPriceIncrease,
		context: 'checkout',
		remainingRenewalsUsingOffer: terms.transition_after_renewal_count,
	} );
}

export function areReceiptItemDiscountsAccurate( receiptDate: string ): boolean {
	const date = new Date( receiptDate );
	const receiptDateUnix = date.getTime() / 1000;
	const receiptTagsAccurateAsOf = 1704218040;
	return receiptDateUnix > receiptTagsAccurateAsOf;
}

export function getReceiptItemOriginalCost( item: ReceiptItem ): number {
	if ( item.type === 'refund' ) {
		return item.subtotal_integer;
	}
	const originalCostOverrides = item.cost_overrides.filter(
		( override ) => override.does_override_original_cost
	);
	if ( originalCostOverrides.length > 0 ) {
		const lastOriginalCostOverride = originalCostOverrides.pop();
		if ( lastOriginalCostOverride ) {
			return lastOriginalCostOverride.new_price_integer;
		}
	}
	if ( item.cost_overrides.length > 0 ) {
		const firstOverride = item.cost_overrides[ 0 ];
		if ( firstOverride ) {
			return firstOverride.old_price_integer;
		}
	}
	return item.subtotal_integer;
}
