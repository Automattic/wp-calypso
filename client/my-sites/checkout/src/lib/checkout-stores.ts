import {
	emptyManagedContactDetails,
	managedContactDetailsUpdaters as updaters,
} from '../types/wpcom-store-state';
import { createValueStore, useValueStore } from './value-store';
import type { DomainContactDetails } from '@automattic/shopping-cart';
import type {
	ManagedContactDetails,
	ManagedContactDetailsErrors,
	PossiblyCompleteDomainContactDetails,
	SitelessCheckoutType,
	VatDetails,
} from '@automattic/wpcom-checkout';

/**
 * The contact details entered in the checkout form.
 */
export const contactDetailsStore = createValueStore< ManagedContactDetails >(
	emptyManagedContactDetails
);

export function useContactDetails(): ManagedContactDetails {
	return useValueStore( contactDetailsStore );
}

function updateContactDetails(
	updater: ( details: ManagedContactDetails ) => ManagedContactDetails
): void {
	contactDetailsStore.set( updater( contactDetailsStore.get() ) );
}

let lastPrefilledEmail = '';

export const contactDetailsActions = {
	updateTaxFields: ( newDetails: ManagedContactDetails ) =>
		updateContactDetails( ( details ) => updaters.updateTaxFields( details, newDetails ) ),

	updateDomainContactFields: ( newDetails: DomainContactDetails ) =>
		updateContactDetails( ( details ) =>
			updaters.updateDomainContactFields( details, newDetails )
		),

	updateEmail: ( email: string ) =>
		updateContactDetails( ( details ) => updaters.updateEmail( details, email ) ),

	prefillEmail: ( email: string ) =>
		updateContactDetails( ( details ) => {
			const currentEmail = details.email?.value ?? '';
			if ( currentEmail && currentEmail !== lastPrefilledEmail ) {
				return details;
			}
			lastPrefilledEmail = email;
			return { ...details, email: { value: email, isTouched: false, errors: [] } };
		} ),

	touchContactFields: () => updateContactDetails( updaters.touchContactFields ),

	applyDomainContactValidationResults: ( errors: ManagedContactDetailsErrors ) =>
		updateContactDetails( ( details ) => updaters.setErrorMessages( details, errors ) ),

	clearDomainContactErrorMessages: () => updateContactDetails( updaters.clearErrorMessages ),

	loadCountryCodeFromGeoIP: ( countryCode: string ) =>
		updateContactDetails( ( details ) =>
			updaters.populateCountryCodeFromGeoIP( details, countryCode )
		),

	loadDomainContactDetailsFromCache: ( cachedDetails: PossiblyCompleteDomainContactDetails ) =>
		updateContactDetails( ( details ) =>
			updaters.populateDomainFieldsFromCache( details, cachedDetails )
		),
};

/**
 * The VAT details being edited in the checkout form, which may differ from
 * the VAT details saved on the server until the contact step is completed.
 */
export const vatDetailsInFormStore = createValueStore< VatDetails >( {} );

/**
 * Where leaving single-page signup goes when it's keeping a preview site: the
 * preview. Undefined otherwise.
 */
export const claimPreviewUrlStore = createValueStore< string | undefined >( undefined );

/**
 * The client ID of the Google reCAPTCHA widget used when creating an account
 * during a logged-out checkout.
 */
export const recaptchaClientIdStore = createValueStore< number >( -1 );

/**
 * What the cart says about a renewal by subscription ID alone, whose URL does
 * not say which kind of purchase it is. `null` until the cart has loaded, so
 * the checkout header can wait for it rather than show the wrong brand. A
 * renewal on a site is `{ sitelessCheckoutType: undefined }`.
 */
export const resolvedRenewalDataStore = createValueStore< {
	sitelessCheckoutType: SitelessCheckoutType;
} | null >( null );

/**
 * True while a term the shopper picked in the redesign's plan card hasn't
 * reached the cart yet, so Pay waits for it rather than offering the total in
 * between.
 */
export const termPickPendingStore = createValueStore< boolean >( false );

/**
 * True while the contact step is completing (its details being validated and
 * sent to the cart). The redesign keeps contact fields editable while the cart
 * updates, but not then: what's sent must be what was checked.
 */
export const contactStepCompletingStore = createValueStore< boolean >( false );

/**
 * True while checkout shows single-page signup, so the host's way out (the
 * masterbar's Back too) goes to the pricing page instead of onboarding.
 */
export const signupCheckoutStore = createValueStore< boolean >( false );

export interface WpcomGiftDetails {
	buyerName: string;
	buyerEmail: string;
	recipientName: string;
	recipientEmail: string;
	recipientEmailConfirmation: string;
	message: string;
}

/**
 * The gift details entered in the gift checkout form.
 */
export const wpcomGiftDetailsStore = createValueStore< WpcomGiftDetails >( {
	buyerName: '',
	buyerEmail: '',
	recipientName: '',
	recipientEmail: '',
	recipientEmailConfirmation: '',
	message: '',
} );

export function useWpcomGiftDetails(): WpcomGiftDetails {
	return useValueStore( wpcomGiftDetailsStore );
}

export function updateWpcomGiftDetails( changes: Partial< WpcomGiftDetails > ): void {
	wpcomGiftDetailsStore.set( { ...wpcomGiftDetailsStore.get(), ...changes } );
}

export function resetCheckoutStores(): void {
	contactDetailsStore.reset();
	lastPrefilledEmail = '';
	termPickPendingStore.reset();
	contactStepCompletingStore.reset();
	vatDetailsInFormStore.reset();
	recaptchaClientIdStore.reset();
	resolvedRenewalDataStore.reset();
	wpcomGiftDetailsStore.reset();
}
