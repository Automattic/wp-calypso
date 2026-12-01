/**
 * Field checks for the signup-v3 detail steps. Each step checks only the fields
 * it shows. The rules and messages match signup-v2's contact and
 * personalization forms, including the business URL check against the live
 * site (skipped with `?_nvc`, as in signup-v2).
 */
import emailValidator from 'email-validator';
import { useTranslate } from 'i18n-calypso';
import { useCallback, useState } from 'react';
import { isSiteActive } from 'calypso/a8c-for-agencies/components/form/utils';
import { CAPTURE_URL_RGX } from 'calypso/blocks/import/util';
import { preventWidows } from 'calypso/lib/formatting';
import { isValidPhoneNumberFormat } from '../../signup-v2/components/multi-step-form/contact-form/hooks/use-contact-form-validation';
import type { SignupData } from '../lib/signup-data';

export type DetailsField = keyof SignupData;
export type AgencyDetailsErrors = Partial< Record< DetailsField, string > >;

const CAPTURE_SOCIAL_URL_RGX =
	/^(https?:\/\/)?(www\.)?(facebook\.com|linkedin\.com|instagram\.com)(\/.*)?$/i;

export default function useAgencyDetailsValidation( fields: DetailsField[] ) {
	const translate = useTranslate();
	const [ errors, setErrors ] = useState< AgencyDetailsErrors >( {} );
	const [ isValidating, setIsValidating ] = useState( false );

	const validate = useCallback(
		async ( data: SignupData ) => {
			const skipURLValidation = new URLSearchParams( window.location.search ).has( '_nvc' );

			const checkUrl = async () => {
				const url = data.agencyUrl.trim();
				if ( ! url ) {
					return translate( "Agency URL can't be empty" );
				}
				if ( ! CAPTURE_URL_RGX.test( url ) ) {
					return translate( 'Please enter a valid URL' );
				}
				if (
					CAPTURE_SOCIAL_URL_RGX.test( url ) ||
					! ( skipURLValidation || ( await isSiteActive( url ) ) )
				) {
					return preventWidows(
						translate(
							"Please enter a valid site URL for your business. If you're experiencing issues contact us at partnerships@automattic.com"
						)
					);
				}
				return undefined;
			};

			const checks: Partial<
				Record< DetailsField, () => Promise< string | undefined > | string | undefined >
			> = {
				firstName: () =>
					data.firstName.trim() ? undefined : translate( "First name can't be empty" ),
				lastName: () =>
					data.lastName.trim() ? undefined : translate( "Last name can't be empty" ),
				email: () => {
					if ( ! data.email.trim() ) {
						return translate( "Email address can't be empty" );
					}
					return emailValidator.validate( data.email.trim() )
						? undefined
						: translate( 'Please provide correct email address' );
				},
				phoneNumber: () =>
					isValidPhoneNumberFormat( {
						phoneNumber: data.phoneNumber,
						phoneNumberFull: data.phoneNumberFull,
					} )
						? undefined
						: translate( 'Please enter a valid phone number' ),
				agencyName: () =>
					data.agencyName.trim() ? undefined : translate( "Agency name can't be empty" ),
				agencyUrl: checkUrl,
				country: () => ( data.country ? undefined : translate( 'Please select your country' ) ),
				servicesOffered: () =>
					data.servicesOffered.length ? undefined : translate( 'Please select services you offer' ),
			};

			setIsValidating( true );
			const next: AgencyDetailsErrors = {};
			for ( const field of fields ) {
				const error = await checks[ field ]?.();
				if ( error ) {
					next[ field ] = String( error );
				}
			}
			setIsValidating( false );

			setErrors( next );
			return Object.keys( next ).length === 0;
		},
		[ fields, translate ]
	);

	const clearError = useCallback( ( field: DetailsField ) => {
		setErrors( ( prev ) => ( { ...prev, [ field ]: undefined } ) );
	}, [] );

	return { errors, validate, clearError, isValidating };
}
