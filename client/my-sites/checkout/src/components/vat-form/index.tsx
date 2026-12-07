import { Field } from '@automattic/wpcom-checkout';
import { Button, CheckboxControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useState, useEffect, useRef, useCallback } from 'react';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import useVatDetails from 'calypso/me/purchases/vat-info/use-vat-details';
import useCountryList, { isVatSupported } from '../../hooks/use-country-list';
import { vatDetailsInFormStore } from '../../lib/checkout-stores';
import { useValueStore } from '../../lib/value-store';
import { useGetVatFormString } from './use-get-string';
import type { CountryListItem } from '@automattic/wpcom-checkout';

import './style.scss';

/**
 * The VAT details saved on the account, for parts of checkout that decide
 * whether to show this form.
 */
export function useSavedVatDetails() {
	return useVatDetails().vatDetails;
}

/**
 * Whether VAT details apply to a country, including a tax country such as
 * Northern Ireland's XI.
 */
export function isVatSupportedForCountry( countries: CountryListItem[], code: string ): boolean {
	return countries
		.filter( isVatSupported )
		.some( ( country ) => country.code === code || country.tax_country_codes.includes( code ) );
}

export function VatForm( {
	section,
	isDisabled,
	countryCode,
	variant = 'checkbox',
	organization,
	address,
}: {
	section: string;
	isDisabled?: boolean;
	/**
	 * How the form is offered:
	 * - `checkbox`: an "Add VAT details" checkbox that opens the fields.
	 * - `business-link`: a "Buying for a business?" link that opens them.
	 * - `embedded`: only the tax ID, inside a business section the parent
	 *   form shows. The name and address come from `organization` and
	 *   `address`, so they aren't asked twice.
	 */
	variant?: 'checkbox' | 'business-link' | 'embedded';
	organization?: string;
	address?: string;

	/**
	 * This is the country code from the parent form, not necessarily from the
	 * VAT details. They may differ. See below for more details.
	 */
	countryCode: string | undefined;
} ) {
	const countries = useCountryList();
	const translate = useTranslate();
	const getVatFormString = useGetVatFormString( countryCode );
	const vatDetailsInForm = useValueStore( vatDetailsInFormStore );
	const setVatDetailsInForm = vatDetailsInFormStore.set;
	const { vatDetails: vatDetailsFromServer, isLoading: isLoadingVatDetails } = useVatDetails();
	const [ isFormActive, setIsFormActive ] = useState< boolean >( false );

	const isVatSupportedFor = useCallback(
		( code: string ) => isVatSupportedForCountry( countries, code ),
		[ countries ]
	);

	// When the form loads or the country code changes, take one of the following
	// actions.
	const previousCountryCode = useRef< string >( '' );
	useEffect( () => {
		if ( ! countryCode || isLoadingVatDetails || countryCode === previousCountryCode.current ) {
			return;
		}

		if ( ! isVatSupportedFor( previousCountryCode.current ) && isVatSupportedFor( countryCode ) ) {
			previousCountryCode.current = countryCode;
			// When the form first loads with a supported country code, pre-fill the
			// form with data from the VAT details endpoint, if any.
			//
			// The exception is the country code because that is not part of this
			// form and is instead part of the parent's form. Even though there is
			// only one field, we must store two values: one for the domain contact
			// info (used by the parent's form and passed in as `countryCode` here)
			// and one for the VAT info. This is because the VAT info sometimes needs
			// a special country code (like `XI` if the Northern Ireland checkbox is
			// checked).
			setVatDetailsInForm( {
				...vatDetailsFromServer,
				// Initialize the VAT country in this form data to match the country in
				// the parent form, which may differ from the country in the saved VAT
				// details unless Northern Ireland is saved.
				country: vatDetailsFromServer.country === 'XI' ? vatDetailsFromServer.country : countryCode,
			} );
			// Pre-check the checkbox to show the form when the country is supported
			// if there are saved VAT details.
			setIsFormActive( Boolean( vatDetailsFromServer.id ) );
			return;
		}

		previousCountryCode.current = countryCode;

		if ( isVatSupportedFor( countryCode ) ) {
			// If the country code in the parent form changes from one supported VAT
			// country to another supported VAT country, set the VAT country code in
			// this form data to match the new country.
			setVatDetailsInForm( {
				...vatDetailsInForm,
				country: countryCode,
			} );
			return;
		}

		// Clear the VAT form and uncheck the checkbox when the country is not
		// supported so that the VAT details are not sent to the server.
		setVatDetailsInForm( {} );
		setIsFormActive( false );
	}, [
		isVatSupportedFor,
		countryCode,
		vatDetailsInForm,
		setVatDetailsInForm,
		vatDetailsFromServer,
		isLoadingVatDetails,
	] );

	// Embedded, the form is open while it's shown, and its details go with it.
	const isEmbedded = variant === 'embedded';
	const isSupported = !! countryCode && isVatSupportedFor( countryCode );
	useEffect( () => {
		if ( ! isEmbedded || ! isSupported || isLoadingVatDetails ) {
			return;
		}
		setIsFormActive( true );
		return () => setVatDetailsInForm( {} );
	}, [ isEmbedded, isSupported, isLoadingVatDetails, setVatDetailsInForm ] );

	// Embedded, the name and address are the contact's own. Saved details keep
	// theirs, as they can't be changed here.
	useEffect( () => {
		if ( ! isEmbedded || ! isFormActive || vatDetailsFromServer.id ) {
			return;
		}
		const details = vatDetailsInFormStore.get();
		if ( details.name !== organization || details.address !== address ) {
			setVatDetailsInForm( { ...details, name: organization, address } );
		}
	}, [
		isEmbedded,
		isFormActive,
		organization,
		address,
		vatDetailsFromServer.id,
		setVatDetailsInForm,
	] );

	if ( ! countryCode || isLoadingVatDetails || ! isSupported ) {
		return null;
	}

	const toggleVatForm = ( isChecked: boolean ) => {
		if ( ! isChecked ) {
			// Clear the VAT form when the checkbox is unchecked so that the VAT
			// details are not sent to the server.
			setVatDetailsInForm( {} );
		} else {
			// Pre-fill the VAT form when the checkbox is checked.
			setVatDetailsInForm( {
				...vatDetailsFromServer,
				// Initialize the VAT country to match the country in the form, which may
				// differ from the country in the saved VAT details.
				country: countryCode,
			} );
		}
		setIsFormActive( isChecked );
	};

	// Northern Ireland is technically in GB but its VAT details need to be
	// registered with the special (non-ISO) 'XI' country code.
	const toggleNorthernIreland = ( isChecked: boolean ) => {
		if ( ! isChecked ) {
			setVatDetailsInForm( {
				...vatDetailsInForm,
				country: countryCode,
			} );
		} else {
			setVatDetailsInForm( {
				...vatDetailsInForm,
				country: 'XI',
			} );
		}
	};

	const businessLink = (
		<div className="vat-form__row">
			<div>
				<Button
					__next40pxDefaultSize
					variant="link"
					aria-expanded={ isFormActive }
					disabled={ isDisabled || ( isFormActive && Boolean( vatDetailsFromServer.id ) ) }
					onClick={ () => toggleVatForm( ! isFormActive ) }
				>
					{ isFormActive
						? translate( 'Not buying for a business' )
						: translate( 'Buying for a business?' ) }
				</Button>
			</div>
		</div>
	);

	const northernIrelandCheckbox = countryCode === 'GB' && (
		<CheckboxControl
			className="vat-form__expand-button"
			checked={ vatDetailsInForm.country === 'XI' }
			onChange={ toggleNorthernIreland }
			label={ translate( 'Is VAT for Northern Ireland?', {
				textOnly: true,
			} ) }
			disabled={ isDisabled }
		/>
	);

	const vatIdField = (
		<Field
			id={ section + '-vat-id' }
			type="text"
			label={ getVatFormString( 'vatIdFieldLabel' ) }
			value={ vatDetailsInForm.id ?? '' }
			disabled={ isDisabled || Boolean( vatDetailsFromServer.id ) }
			onChange={ ( newValue: string ) => {
				setVatDetailsInForm( {
					...vatDetailsInForm,
					id: newValue,
				} );
			} }
			prefix={ vatDetailsInForm?.country ? vatDetailsInForm.country : '' }
		/>
	);

	const changeExplanation = vatDetailsFromServer.id && (
		<div>
			<FormSettingExplanation>
				{ getVatFormString( 'vatIdChangeExplanation' ) }
			</FormSettingExplanation>
		</div>
	);

	if ( isEmbedded ) {
		return (
			<>
				{ vatIdField }
				{ northernIrelandCheckbox }
				{ changeExplanation }
			</>
		);
	}

	if ( ! isFormActive ) {
		if ( variant === 'business-link' ) {
			return businessLink;
		}
		return (
			<div className="vat-form__row">
				<CheckboxControl
					className="vat-form__expand-button"
					checked={ isFormActive }
					onChange={ toggleVatForm }
					label={ getVatFormString( 'addVatCheckboxLabel' ) }
					disabled={ isDisabled }
				/>
			</div>
		);
	}

	return (
		<>
			{ variant === 'business-link' ? (
				<>
					{ businessLink }
					{ northernIrelandCheckbox && (
						<div className="vat-form__row">{ northernIrelandCheckbox }</div>
					) }
				</>
			) : (
				<div className="vat-form__row">
					<CheckboxControl
						className="vat-form__expand-button"
						checked={ isFormActive }
						onChange={ toggleVatForm }
						label={ getVatFormString( 'addVatCheckboxLabel' ) }
						disabled={ isDisabled || Boolean( vatDetailsFromServer.id ) }
					/>
					{ northernIrelandCheckbox }
				</div>
			) }
			<div className="vat-form__expanded">
				<div className="vat-form__row">
					<Field
						id={ section + '-vat-organization' }
						type="text"
						label={ getVatFormString( 'organizationFieldLabel' ) }
						value={ vatDetailsInForm.name ?? '' }
						disabled={ isDisabled }
						onChange={ ( newValue: string ) => {
							setVatDetailsInForm( {
								...vatDetailsInForm,
								name: newValue,
							} );
						} }
					/>
					{ vatIdField }
				</div>
				<div className="vat-form__row vat-form__row--full-width">
					<Field
						id={ section + '-vat-address' }
						type="text"
						label={ getVatFormString( 'vatAddressFieldLabel' ) }
						value={ vatDetailsInForm.address ?? '' }
						autoComplete={ `section-${ section } street-address` }
						disabled={ isDisabled }
						onChange={ ( newValue: string ) => {
							setVatDetailsInForm( {
								...vatDetailsInForm,
								address: newValue,
							} );
						} }
					/>
				</div>
			</div>
			{ changeExplanation }
		</>
	);
}
