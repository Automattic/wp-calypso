/**
 * Which checkout a visitor is in, for Tracks funnels: Calypso's super props
 * (`client/lib/analytics/super-props.js`) add it to every event as
 * `checkout_variant`. Only single-page signup sets one so far.
 *
 * No imports: every Calypso page loads this file with the super props.
 */

export const SINGLE_PAGE_SIGNUP_VARIANT = 'single_page_signup';

const PURCHASE_KEY = 'checkout_variant_purchase';
// The pages after Pay (pending, thank-you) come within minutes; later visits
// in the same tab aren't part of that purchase.
const PURCHASE_MAX_AGE_MS = 60 * 60 * 1000;

export interface CheckoutVariantPurchase {
	variant: string;
	/** When Pay was pressed. */
	at: number;
	/** Whether the pages after Pay have recorded the signup's completion. */
	isRecorded?: boolean;
}

let pageVariant: string | undefined;

/** Set while checkout shows a variant, and cleared when it goes. */
export function setCheckoutVariantForTracks( variant: string | undefined ) {
	pageVariant = variant;
}

/** On Pay: the pages after it, in this tab, still belong to the variant. */
export function rememberCheckoutVariantPurchase( purchase: CheckoutVariantPurchase ) {
	try {
		window.sessionStorage.setItem( PURCHASE_KEY, JSON.stringify( purchase ) );
	} catch {}
}

export function readCheckoutVariantPurchase(): CheckoutVariantPurchase | undefined {
	try {
		const purchase = JSON.parse( window.sessionStorage.getItem( PURCHASE_KEY ) ?? 'null' );
		if (
			typeof purchase?.variant === 'string' &&
			typeof purchase.at === 'number' &&
			Date.now() - purchase.at < PURCHASE_MAX_AGE_MS
		) {
			return purchase;
		}
	} catch {}
	return undefined;
}

/** The super props' share: the variant on its page, and on checkout's pages after its Pay. */
export function getCheckoutVariantTracksProps(): { checkout_variant?: string } {
	if ( pageVariant ) {
		return { checkout_variant: pageVariant };
	}
	if ( typeof window !== 'undefined' && window.location?.pathname.startsWith( '/checkout/' ) ) {
		const purchase = readCheckoutVariantPurchase();
		if ( purchase ) {
			return { checkout_variant: purchase.variant };
		}
	}
	return {};
}
