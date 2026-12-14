import {
	userPaymentMethodDeleteMutation,
	userPaymentMethodsQueryKey,
	userPurchasesQuery,
} from '@automattic/api-queries';
import { useLocale } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { PaymentLogo } from '@automattic/wpcom-checkout';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useState } from 'react';
import { TaxInfoArea } from 'calypso/my-sites/checkout/src/components/payment-method-tax-info';
import {
	useCheckoutCartKey,
	useCheckoutNotices,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import { existingCardPrefix } from 'calypso/my-sites/checkout/src/hooks/use-create-payment-methods/use-create-existing-cards';
import { useStoredPaymentMethods } from 'calypso/my-sites/checkout/src/hooks/use-stored-payment-methods';
import { RemoveLink } from './cart-cards/item';
import type { StoredPaymentMethodCard } from '@automattic/api-core';
import type { PaymentMethod } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

const BRAND_NAMES: Record< string, string > = {
	visa: 'Visa',
	mastercard: 'Mastercard',
	amex: 'American Express',
	american_express: 'American Express',
	discover: 'Discover',
	jcb: 'JCB',
	diners: 'Diners Club',
	unionpay: 'UnionPay',
	cartes_bancaires: 'Cartes Bancaires',
};

// PaymentLogo knows Amex as "amex"; stored cards can say "american_express".
const LOGO_BRANDS: Record< string, string > = { american_express: 'amex' };

const getBrandKey = ( card: StoredPaymentMethodCard ) =>
	( card.display_brand || card.card_type || '' ).toLowerCase();

const getBrandName = ( brandKey: string ) =>
	BRAND_NAMES[ brandKey ] ?? brandKey.charAt( 0 ).toUpperCase() + brandKey.slice( 1 );

/**
 * A saved card's tile: "Visa ending in 4242" with the brand's mark after it,
 * the name on it and when it expires, then where it's billed. Read from the
 * stored cards checkout has already loaded; anything else keeps its label.
 */
export function SavedCardContent( { method }: { method: PaymentMethod } ): ReactNode {
	const translate = useTranslate();
	const locale = useLocale();
	const card = useStoredCard( method );
	if ( ! card ) {
		return <span className="checkout-redesign-payment-tabs__label">{ method.label }</span>;
	}

	const brandKey = getBrandKey( card );
	const brandName = getBrandName( brandKey );
	const expires =
		card.card_expiry_month && card.card_expiry_year
			? `${ card.card_expiry_month.padStart( 2, '0' ) }/${ card.card_expiry_year.slice( -2 ) }`
			: new Date( card.expiry ).toLocaleDateString( 'en-US', {
					month: '2-digit',
					year: '2-digit',
				} );

	const { postal_code: postalCode, country_code: countryCode } = card.tax_location ?? {};
	let country = countryCode;
	try {
		country = countryCode
			? new Intl.DisplayNames( [ locale ], { type: 'region' } ).of( countryCode )
			: undefined;
	} catch {
		// An unknown code shows as it is.
	}
	const billing = [ postalCode, country ].filter( Boolean ).join( ', ' );

	return (
		<span className="checkout-redesign-saved-card">
			<span className="checkout-redesign-saved-card__text">
				<span className="checkout-redesign-saved-card__title-row">
					<span className="checkout-redesign-saved-card__title">
						{ translate( '%(brand)s ending in %(last4)s', {
							args: { brand: brandName, last4: card.card_last_4 },
						} ) }
					</span>
					<span className="checkout-redesign-saved-card__mark">
						<PaymentLogo brand={ LOGO_BRANDS[ brandKey ] ?? brandKey } isSummary />
					</span>
				</span>
				<span>
					{ translate( '%(name)s, expires %(date)s', {
						args: { name: card.name, date: expires },
					} ) }
				</span>
				{ billing && (
					<span className="checkout-redesign-saved-card__billing">
						{ translate( 'Billing: %(place)s', { args: { place: billing } } ) }
					</span>
				) }
			</span>
		</span>
	);
}

/** The stored card a saved-card payment method stands for, from checkout's own query. */
function useStoredCard( method: PaymentMethod ): StoredPaymentMethodCard | undefined {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { paymentMethods } = useStoredPaymentMethods( {
		type: 'all',
		isForBusiness: responseCart.tax?.location?.is_for_business ?? false,
	} );
	const card = paymentMethods.find(
		( stored ) => `${ existingCardPrefix }${ stored.stored_details_id }` === method.id
	);
	return card && 'card_last_4' in card ? card : undefined;
}

/**
 * The design's "Edit" on a saved card's billing line: Calypso's billing editor
 * (TaxInfoArea) as a link. It sits beside the card's tile, not in it, since
 * the tile is itself a button.
 */
export function SavedCardEdit( { method }: { method: PaymentMethod } ) {
	const card = useStoredCard( method );
	if ( ! card ) {
		return null;
	}
	return (
		<div className="checkout-redesign-saved-card__edit">
			<TaxInfoArea
				isEditLink
				last4={ card.card_last_4 }
				brand={ card.card_type }
				storedDetailsId={ card.stored_details_id }
				paymentPartnerProcessorId={ card.payment_partner }
			/>
		</div>
	);
}

/**
 * "Remove" on a saved card. It deletes the card from the account, not just from
 * this order, so the dialog says so and counts the subscriptions that pay with
 * it. Once it's gone, checkout picks the next way to pay.
 */
export function SavedCardRemove( {
	method,
	isDisabled,
}: {
	method: PaymentMethod;
	isDisabled: boolean;
} ) {
	const translate = useTranslate();
	const card = useStoredCard( method );
	const { showNotice } = useCheckoutNotices();
	const queryClient = useQueryClient();
	const [ hasAsked, setHasAsked ] = useState( false );
	const { data: purchases } = useQuery( { ...userPurchasesQuery(), enabled: hasAsked } );
	const { mutate: deleteCard, isPending } = useMutation( userPaymentMethodDeleteMutation() );
	if ( ! card ) {
		return null;
	}

	const name = String(
		translate( '%(brand)s ending in %(last4)s', {
			args: { brand: getBrandName( getBrandKey( card ) ), last4: card.card_last_4 },
		} )
	);
	const subscriptionCount = purchases?.filter(
		( purchase ) =>
			String( purchase.stored_details_id ) === String( card.stored_details_id ) &&
			purchase.might_still_auto_renew
	).length;

	let subscriptions: ReactNode = null;
	if ( subscriptionCount === undefined ) {
		// Still loading, or it failed: say what could happen.
		subscriptions = translate(
			'Any subscriptions that use it will stop renewing automatically until you add another payment method.'
		);
	} else if ( subscriptionCount > 0 ) {
		subscriptions = translate(
			'%(count)d subscription uses it, and will stop renewing automatically until you add another payment method.',
			'%(count)d subscriptions use it, and will stop renewing automatically until you add another payment method.',
			{ count: subscriptionCount, args: { count: subscriptionCount } }
		);
	}

	return (
		<RemoveLink
			name={ name }
			description={
				<>
					{ translate( 'This deletes the card from your WordPress.com account.' ) }
					{ subscriptions && <> { subscriptions }</> }
				</>
			}
			disabled={ isDisabled || isPending }
			onPress={ () => setHasAsked( true ) }
			// The dialog only has a Cancel button when there's something for it to do.
			onCancel={ () => setHasAsked( false ) }
			onRemove={ () =>
				deleteCard( card.stored_details_id, {
					onSuccess: () => {
						// Take it off the list now, so it can't be paid with while the list reloads.
						queryClient.setQueriesData< unknown >(
							{ queryKey: userPaymentMethodsQueryKey },
							( stored: unknown ) =>
								Array.isArray( stored )
									? stored.filter( ( item ) => item.stored_details_id !== card.stored_details_id )
									: stored
						);
					},
					onError: () =>
						showNotice( {
							status: 'error',
							content: translate( 'The card couldn’t be removed. Please try again.' ),
						} ),
				} )
			}
		/>
	);
}
