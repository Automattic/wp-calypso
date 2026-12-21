import emailValidator from 'email-validator';
import { updateWpcomGiftDetails, type WpcomGiftDetails } from './checkout-stores';
import type { ResponseCart } from '@automattic/shopping-cart';
import type { LocalizeProps } from 'i18n-calypso';

export const WPCOM_GIFT_NAME_MAX_LENGTH = 100;
export const WPCOM_GIFT_EMAIL_MAX_LENGTH = 100;
export const WPCOM_GIFT_MESSAGE_MAX_LENGTH = 600;
const WPCOM_GIFT_LOGIN_STORAGE_KEY = 'wpcom_gift_checkout_details';

export type WpcomGiftDetailsErrors = Partial< Record< keyof WpcomGiftDetails, string > >;

function isValidGiftEmail( email: string ): boolean {
	return email.length <= WPCOM_GIFT_EMAIL_MAX_LENGTH && emailValidator.validate( email );
}

export function getWpcomGiftDetailsErrors(
	details: WpcomGiftDetails,
	translate: LocalizeProps[ 'translate' ]
): WpcomGiftDetailsErrors {
	const errors: WpcomGiftDetailsErrors = {};
	const nameTooLong = String(
		translate( 'Please use %(maxLength)d characters or fewer.', {
			args: { maxLength: WPCOM_GIFT_NAME_MAX_LENGTH },
		} )
	);

	if ( ! details.buyerName.trim() ) {
		errors.buyerName = String( translate( 'Please enter your name.' ) );
	} else if ( details.buyerName.trim().length > WPCOM_GIFT_NAME_MAX_LENGTH ) {
		errors.buyerName = nameTooLong;
	}

	if ( ! isValidGiftEmail( details.buyerEmail.trim() ) ) {
		errors.buyerEmail = String( translate( 'Please enter a valid email address.' ) );
	}

	if ( ! details.recipientName.trim() ) {
		errors.recipientName = String( translate( 'Please enter their name.' ) );
	} else if ( details.recipientName.trim().length > WPCOM_GIFT_NAME_MAX_LENGTH ) {
		errors.recipientName = nameTooLong;
	}

	if ( ! isValidGiftEmail( details.recipientEmail.trim() ) ) {
		errors.recipientEmail = String( translate( 'Please enter a valid email address.' ) );
	}

	if (
		details.recipientEmailConfirmation.trim().toLowerCase() !==
		details.recipientEmail.trim().toLowerCase()
	) {
		errors.recipientEmailConfirmation = String( translate( 'The emails don’t match.' ) );
	}

	if ( details.message.length > WPCOM_GIFT_MESSAGE_MAX_LENGTH ) {
		errors.message = String( translate( 'Please shorten your message.' ) );
	}

	return errors;
}

export function addWpcomGiftDetailsToCart(
	responseCart: ResponseCart,
	details: WpcomGiftDetails
): ResponseCart {
	return {
		...responseCart,
		products: responseCart.products.map( ( product ) =>
			product.extra.isWpcomGiftSitelessCheckout
				? {
						...product,
						extra: {
							...product.extra,
							gift_buyer_name: details.buyerName.trim(),
							gift_buyer_email: details.buyerEmail.trim(),
							gift_recipient_name: details.recipientName.trim(),
							gift_recipient_email: details.recipientEmail.trim(),
							gift_message: details.message.trim(),
						},
					}
				: product
		),
	};
}

export function saveWpcomGiftDetailsForLogin( details: WpcomGiftDetails ): void {
	const hasAnyDetail = Object.values( details ).some( ( value ) => value.trim().length > 0 );
	if ( ! hasAnyDetail ) {
		return;
	}
	try {
		window.sessionStorage.setItem( WPCOM_GIFT_LOGIN_STORAGE_KEY, JSON.stringify( details ) );
	} catch {
		// Storage may be unavailable in restricted browsing modes.
	}
}

export function restoreWpcomGiftDetailsAfterLogin(): void {
	try {
		const raw = window.sessionStorage.getItem( WPCOM_GIFT_LOGIN_STORAGE_KEY );
		if ( ! raw ) {
			return;
		}
		window.sessionStorage.removeItem( WPCOM_GIFT_LOGIN_STORAGE_KEY );
		const parsed = JSON.parse( raw ) as Partial< WpcomGiftDetails >;
		updateWpcomGiftDetails( {
			buyerName: typeof parsed.buyerName === 'string' ? parsed.buyerName : '',
			buyerEmail: typeof parsed.buyerEmail === 'string' ? parsed.buyerEmail : '',
			recipientName: typeof parsed.recipientName === 'string' ? parsed.recipientName : '',
			recipientEmail: typeof parsed.recipientEmail === 'string' ? parsed.recipientEmail : '',
			recipientEmailConfirmation:
				typeof parsed.recipientEmailConfirmation === 'string'
					? parsed.recipientEmailConfirmation
					: '',
			message: typeof parsed.message === 'string' ? parsed.message : '',
		} );
	} catch {
		// Ignore unavailable storage or malformed data.
	}
}
