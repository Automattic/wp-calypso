import { getPrototypeSignupAnswers } from '@automattic/api-queries';
import { usePrototypeOverrides } from '../components/prototype-controls/use-prototype-overrides';
import type {
	SignupAnswers,
	SignupGoal,
	SignupProduct,
	SignupService,
} from '@automattic/api-queries';

export type { SignupAnswers, SignupGoal, SignupProduct, SignupService };

const NO_ANSWERS: SignupAnswers = { goals: [], products: [], services: [] };

/**
 * What the agency told us at signup: its goals (most important first), the products it
 * already uses with clients, and the services it offers. The API doesn't return them yet,
 * so for now they come from the prototype controls; without them, nothing is tailored.
 */
export function useSignupAnswers(): SignupAnswers {
	usePrototypeOverrides();
	return getPrototypeSignupAnswers() ?? NO_ANSWERS;
}

export const hasAnswers = ( answers: SignupAnswers ) =>
	answers.goals.length > 0 || answers.products.length > 0 || answers.services.length > 0;

/** Whether the agency builds or runs stores: it uses WooCommerce or offers ecommerce work. */
export const buildsStores = ( answers: SignupAnswers ) =>
	answers.products.includes( 'WooCommerce' ) ||
	answers.services.includes( 'ecommerce_development' );

/**
 * The agency's logo: the one saved on its profile, or else the site icon of its website,
 * found the way the signup form finds it.
 */
export function getAgencyLogoUrl( url?: string, savedLogoUrl?: string | null ) {
	if ( savedLogoUrl ) {
		return savedLogoUrl;
	}
	if ( ! url ) {
		return undefined;
	}
	try {
		const domain = new URL(
			/^https?:\/\//.test( url ) ? url : `https://${ url }`
		).hostname.replace( /^www\./, '' );
		return `https://www.google.com/s2/favicons?domain=${ encodeURIComponent( domain ) }&sz=128`;
	} catch {
		return undefined;
	}
}
