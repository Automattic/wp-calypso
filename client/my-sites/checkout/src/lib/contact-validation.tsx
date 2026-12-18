import {
	validateDomainContactInformation,
	validateGoogleWorkspaceContactInformation,
	validateSignupUser,
	validateTaxContactInformation,
} from '@automattic/api-core';
import {
	getDomain,
	isDomainTransfer,
	isDomainProduct,
	isDomainMapping,
	isGSuiteOrGoogleWorkspaceProductSlug,
} from '@automattic/calypso-products';
import { getContactDetailsType } from '@automattic/wpcom-checkout';
import debugFactory from 'debug';
import { useTranslate } from 'i18n-calypso';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import { login } from 'calypso/lib/paths';
import { addQueryArgs } from 'calypso/lib/route';
import {
	isCompleteAndValid,
	prepareDomainContactValidationRequest,
	prepareGSuiteContactValidationRequest,
	formatDomainContactValidationResponse,
	getSignupValidationErrorResponse,
} from '../types/wpcom-store-state';
import { wpcomGiftDetailsStore } from './checkout-stores';
import { saveWpcomGiftDetailsForLogin } from './wpcom-gift-details';
import type { RequestCartProduct, ResponseCart } from '@automattic/shopping-cart';
import type {
	ManagedContactDetails,
	ManagedContactDetailsErrors,
	DomainContactValidationResponse,
	ContactDetailsType,
	ContactValidationRequestContactInformation,
	SignupValidationResponse,
	RawDomainContactValidationResponse,
	RawContactValidationResponseMessages,
	ContactValidationResponseMessages,
} from '@automattic/wpcom-checkout';
import type { TranslateResult } from 'i18n-calypso';

const debug = debugFactory( 'calypso:composite-checkout:contact-validation' );

const getEmailTakenLoginRedirectMessage = (
	emailAddress: string,
	translate: ReturnType< typeof useTranslate >,
	getCheckoutUrl: () => string,
	isDomainSignup = false
) => {
	const { href, pathname } = new URL( getCheckoutUrl() );

	// Users with a WP.com account should return to the checkout page
	// once they are logged in to complete the process. The flow for them is
	// checkout -> login -> checkout.
	const currentURLQueryParameters = Object.fromEntries( new URL( href ).searchParams.entries() );
	// Domain signup keeps its cart in the tab instead, so it needs no `cart`.
	if ( isDomainSignup ) {
		delete currentURLQueryParameters.cart;
	}
	const redirectTo = addQueryArgs(
		{
			...currentURLQueryParameters,
			// For /checkout/no-site, ensure cart=no-user is present so that post-login product
			// loading from localStorage works (needed by the onboarding-registrationless flow).
			...( pathname.includes( '/checkout/no-site' ) && ! isDomainSignup && { cart: 'no-user' } ),
			flow: 'coming_from_login',
		},
		pathname
	);

	const loginUrl = login( { redirectTo, emailAddress } );

	recordTracksEvent( 'calypso_checkout_wpcom_email_exists', {
		email: emailAddress,
	} );

	return translate(
		'That email address is already in use. If you have an existing account, {{a}}please log in{{/a}}.',
		{
			components: {
				a: (
					<a
						onClick={ () => {
							saveWpcomGiftDetailsForLogin( wpcomGiftDetailsStore.get() );
							recordTracksEvent( 'calypso_checkout_composite_login_click', {
								email: emailAddress,
							} );
						} }
						href={ loginUrl }
					/>
				),
			},
		}
	);
};

const isEmailTaken = ( emailErrors: Record< string, string > ) =>
	Object.prototype.hasOwnProperty.call( emailErrors, 'taken' );

const getEmailValidationErrors = ( validationResult: unknown ): TranslateResult[] =>
	( validationResult as { messages?: { email?: TranslateResult[] } } ).messages?.email ?? [];

export async function validateLoggedOutEmailOnBlur(
	email: string,
	translate: ReturnType< typeof useTranslate >,
	applyDomainContactValidationResults: ( results: ManagedContactDetailsErrors ) => void,
	getCheckoutUrl: () => string
): Promise< void > {
	if ( ! email.trim() ) {
		return;
	}
	// The server says what's wrong with an address that has an "@"; one
	// without can't be an address, so it's not worth asking.
	if ( ! email.includes( '@' ) ) {
		applyDomainContactValidationResults( {
			email: [ translate( 'Please enter a valid email address.' ) ],
		} );
		return;
	}
	try {
		const { validationResult } = await getSignupEmailValidationResult(
			email,
			( newEmail: string ) =>
				getEmailTakenLoginRedirectMessage( newEmail, translate, getCheckoutUrl )
		);
		if ( isContactValidationResponse( validationResult ) && ! validationResult.success ) {
			applyDomainContactValidationResults(
				formatDomainContactValidationResponse( validationResult )
			);
		}
	} catch ( error ) {
		debug( 'email validation on blur failed', error );
	}
}

async function runContactValidationCheck(
	contactInfo: ManagedContactDetails,
	responseCart: ResponseCart
): Promise< DomainContactValidationResponse > {
	const contactDetailsType = getContactDetailsType( responseCart );
	debug( 'validating contact details for', contactDetailsType );

	switch ( contactDetailsType ) {
		case 'tax':
			return getTaxValidationResult( contactInfo );
		case 'domain':
			return getDomainValidationResult( responseCart.products, contactInfo );
		case 'gsuite':
			return getGSuiteValidationResult( responseCart.products, contactInfo );
		default:
			return isCompleteAndValid( contactInfo )
				? { success: true }
				: { success: false, messages: {}, messages_simple: [] };
	}
}

async function runLoggedOutEmailValidationCheck(
	contactInfo: ManagedContactDetails,
	translate: ReturnType< typeof useTranslate >,
	getCheckoutUrl: () => string,
	isDomainSignup: boolean
): Promise< { validationResult: unknown; emailErrors: Record< string, string > } > {
	const email = contactInfo.email?.value ?? '';
	return getSignupEmailValidationResult( email, ( newEmail: string ) =>
		getEmailTakenLoginRedirectMessage( newEmail, translate, getCheckoutUrl, isDomainSignup )
	);
}

export async function validateContactDetails(
	contactInfo: ManagedContactDetails,
	isLoggedOutCart: boolean,
	responseCart: ResponseCart,
	showErrorMessageBriefly: ( message: TranslateResult ) => void,
	applyDomainContactValidationResults: ( results: ManagedContactDetailsErrors ) => void,
	clearDomainContactErrorMessages: () => void,
	translate: ReturnType< typeof useTranslate >,
	shouldDisplayErrors: boolean,
	getCheckoutUrl: () => string,
	isDomainSignup = false
): Promise< boolean > {
	debug( 'validating contact details; shouldDisplayErrors', shouldDisplayErrors );

	recordTracksEvent( 'calypso_checkout_validating_contact_info', {
		country: contactInfo.countryCode?.value,
		postal: contactInfo.postalCode?.value,
	} );

	const completeValidationCheck = ( validationResult: unknown ): boolean => {
		debug( 'validating contact details result', validationResult );
		if ( shouldDisplayErrors ) {
			handleContactValidationResult( {
				translate,
				showErrorMessage: showErrorMessageBriefly,
				validationResult,
				applyDomainContactValidationResults,
				clearDomainContactErrorMessages,
			} );
		}
		const isValid = isContactValidationResponseValid( validationResult );
		if (
			! isValid &&
			shouldDisplayErrors &&
			isContactValidationResponse( validationResult ) &&
			! validationResult.success
		) {
			recordTracksEvent( 'calypso_checkout_contact_info_validation_failed', {
				country: contactInfo.countryCode?.value,
				messages: validationResult.messages_simple?.join( ', ' ),
			} );
		}
		return isValid;
	};

	if ( isLoggedOutCart ) {
		const { validationResult: loggedOutValidationResult, emailErrors } =
			await runLoggedOutEmailValidationCheck(
				contactInfo,
				translate,
				getCheckoutUrl,
				isDomainSignup
			);
		if ( shouldDisplayErrors ) {
			handleContactValidationResult( {
				translate,
				showErrorMessage: showErrorMessageBriefly,
				validationResult: loggedOutValidationResult,
				applyDomainContactValidationResults,
				clearDomainContactErrorMessages,
				errorMessage: isEmailTaken( emailErrors )
					? getEmailValidationErrors( loggedOutValidationResult )[ 0 ]
					: undefined,
			} );
		}

		if ( ! isContactValidationResponseValid( loggedOutValidationResult ) ) {
			if ( shouldDisplayErrors ) {
				recordTracksEvent( 'calypso_checkout_contact_email_validation_failed', {
					country: contactInfo.countryCode?.value,
					error_codes: Object.keys( emailErrors ).join( ', ' ) || undefined,
					messages: Object.values( emailErrors ).join( ', ' ) || undefined,
				} );
			}
			return false;
		}
	}

	return completeValidationCheck( await runContactValidationCheck( contactInfo, responseCart ) );
}

function isSignupValidationResponse( data: unknown ): data is SignupValidationResponse {
	const dataResponse = data as SignupValidationResponse;
	if ( dataResponse?.success !== false && dataResponse?.success !== true ) {
		return false;
	}
	return true;
}

function isRawContactValidationResponse(
	data: unknown
): data is RawDomainContactValidationResponse {
	const dataResponse = data as RawDomainContactValidationResponse;
	return dataResponse?.success === false || dataResponse?.success === true;
}

function isContactValidationResponse( data: unknown ): data is DomainContactValidationResponse {
	const dataResponse = data as DomainContactValidationResponse;
	return dataResponse?.success === false || dataResponse?.success === true;
}

export function isContactValidationResponseValid( data: unknown ): boolean {
	if ( ! isContactValidationResponse( data ) ) {
		throw new Error( 'Invalid contact validation response.' );
	}
	if ( ! data.success ) {
		debug( 'Validation response says that the contact details not valid' );
		return false;
	}
	return true;
}

function prepareContactDetailsForValidation(
	type: ContactDetailsType,
	contactDetails: ManagedContactDetails
): ContactValidationRequestContactInformation {
	if ( type === 'domain' || type === 'tax' ) {
		const { contact_information } = prepareDomainContactValidationRequest( contactDetails );
		return contact_information;
	}
	if ( type === 'gsuite' ) {
		const { contact_information } = prepareGSuiteContactValidationRequest( contactDetails );
		return contact_information;
	}
	throw new Error( `Unknown validation type: ${ type }` );
}

// https://stackoverflow.com/a/65072147/2615868
export const hydrateNestedObject = (
	obj: Record< string, unknown > | unknown = {},
	paths: string[] = [],
	value: unknown
): Record< string, unknown > => {
	const inputObj = obj === null ? {} : { ...( obj as Record< string, unknown > ) };

	if ( paths.length === 0 ) {
		return inputObj;
	}

	if ( paths.length === 1 ) {
		const path = paths[ 0 ];
		inputObj[ path ] = value;
		return { ...inputObj, [ path ]: value };
	}

	const [ path, ...rest ] = paths;
	const currentNode = inputObj[ path ];

	const childNode = hydrateNestedObject( currentNode, rest, value );

	return { ...inputObj, [ path ]: childNode };
};

async function wpcomValidateSignupEmail( email: string ): Promise< SignupValidationResponse > {
	const data = await validateSignupUser( {
		email,
		locale: getLocaleSlug() ?? undefined,
		is_from_registrationless_checkout: true,
	} );
	if ( ! isSignupValidationResponse( data ) ) {
		throw new Error( 'Signup validation returned unknown response.' );
	}
	return data;
}

function convertValidationMessages(
	rawMessages: RawContactValidationResponseMessages
): ContactValidationResponseMessages {
	// Reshape the error messages to a nested object
	const formattedMessages = Object.keys( rawMessages ).reduce( ( obj, key ) => {
		const messages = rawMessages[ key as keyof typeof rawMessages ];
		const fieldKeys = key.split( '.' );
		return hydrateNestedObject( obj, fieldKeys, messages );
	}, {} );
	debug( 'Parsed validation error messages keys', rawMessages, 'into', formattedMessages );
	return formattedMessages;
}

function convertValidationResponse( rawResponse: unknown ): DomainContactValidationResponse {
	if ( ! isRawContactValidationResponse( rawResponse ) ) {
		throw new Error( 'Contact validation returned unknown response.' );
	}
	if ( rawResponse.success ) {
		return { success: true };
	}
	return {
		success: false,
		messages: convertValidationMessages( rawResponse.messages ),
		messages_simple: rawResponse.messages_simple,
	};
}

async function wpcomValidateTaxContactInformation(
	contactInformation: ContactValidationRequestContactInformation
): Promise< DomainContactValidationResponse > {
	return convertValidationResponse(
		await validateTaxContactInformation( { contact_information: contactInformation } )
	);
}

async function wpcomValidateDomainContactInformation(
	contactInformation: ContactValidationRequestContactInformation,
	domainNames: string[]
): Promise< DomainContactValidationResponse > {
	return convertValidationResponse(
		await validateDomainContactInformation( contactInformation, domainNames )
	);
}

async function wpcomValidateGSuiteContactInformation(
	contactInformation: ContactValidationRequestContactInformation,
	domainNames: string[]
): Promise< DomainContactValidationResponse > {
	return convertValidationResponse(
		await validateGoogleWorkspaceContactInformation( contactInformation, domainNames )
	);
}

export async function getTaxValidationResult(
	contactInfo: ManagedContactDetails
): Promise< DomainContactValidationResponse > {
	const formattedContactDetails = prepareContactDetailsForValidation( 'tax', contactInfo );
	return wpcomValidateTaxContactInformation( formattedContactDetails );
}

async function getDomainValidationResult(
	products: RequestCartProduct[],
	contactInfo: ManagedContactDetails
): Promise< DomainContactValidationResponse > {
	const domainNames = products
		.filter( ( product ) => isDomainProduct( product ) || isDomainTransfer( product ) )
		.filter( ( product ) => ! isDomainMapping( product ) )
		.map( getDomain );
	const formattedContactDetails = prepareContactDetailsForValidation( 'domain', contactInfo );
	return wpcomValidateDomainContactInformation( formattedContactDetails, domainNames );
}

async function getGSuiteValidationResult(
	products: RequestCartProduct[],
	contactInfo: ManagedContactDetails
): Promise< DomainContactValidationResponse > {
	const domainNames = products
		.filter( ( item ) => isGSuiteOrGoogleWorkspaceProductSlug( item.product_slug ) )
		.map( getDomain );
	const formattedContactDetails = prepareContactDetailsForValidation( 'gsuite', contactInfo );
	return wpcomValidateGSuiteContactInformation( formattedContactDetails, domainNames );
}

function handleContactValidationResult( {
	translate,
	showErrorMessage,
	validationResult,
	applyDomainContactValidationResults,
	clearDomainContactErrorMessages,
	errorMessage,
}: {
	translate: ReturnType< typeof useTranslate >;
	showErrorMessage: ( message: TranslateResult ) => void;
	errorMessage?: TranslateResult;
	validationResult: unknown;
	applyDomainContactValidationResults: ( results: ManagedContactDetailsErrors ) => void;
	clearDomainContactErrorMessages: () => void;
} ) {
	if ( ! isContactValidationResponse( validationResult ) ) {
		return;
	}

	if ( ! validationResult ) {
		showErrorMessage(
			String(
				translate(
					'There was an error validating your contact information. Please contact support.'
				)
			)
		);
	}
	if ( validationResult && ! validationResult.success && validationResult.messages ) {
		showErrorMessage(
			errorMessage ??
				String(
					translate(
						'We could not validate your contact information. Please review and update all the highlighted fields.'
					)
				)
		);
	}
	if ( validationResult?.success ) {
		clearDomainContactErrorMessages();
	} else {
		applyDomainContactValidationResults(
			formatDomainContactValidationResponse( validationResult ?? {} )
		);
	}
}

async function getSignupEmailValidationResult(
	email: string,
	emailTakenLoginRedirect: ( email: string ) => TranslateResult
) {
	const response = await wpcomValidateSignupEmail( email );
	// Keep the raw messages from the endpoint before they are replaced below; they
	// are keyed by error code, which is what makes a failure attributable.
	const emailErrors = response.messages?.email ?? {};
	const signupValidationErrorResponse = getSignupValidationErrorResponse(
		response,
		email,
		emailTakenLoginRedirect
	);

	if ( Object.keys( signupValidationErrorResponse ).length === 0 ) {
		return { validationResult: response, emailErrors };
	}
	const validationResponse = {
		...response,
		messages: signupValidationErrorResponse,
	};
	return { validationResult: validationResponse, emailErrors };
}
