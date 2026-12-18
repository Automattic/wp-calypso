import { type DomainContactDetails, type StatesListItem } from '@automattic/api-core';
import { useViewportMatch } from '@wordpress/compose';
import { type Field, type FormField } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { createFieldAsyncValidator, type AsyncValidator } from './contact-validation-utils';
import {
	CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES,
	CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES,
} from './custom-form-fieldsets/constants';
import { getCountryPostalCodeSupport } from './custom-form-fieldsets/get-country-postal-code-support';
import { type CountryListItem } from './custom-form-fieldsets/types';

const ADDRESS_LINE_MIN_LENGTH = 2;

const getPostalCodeLabel = ( countryCode: string ): string => {
	switch ( countryCode ) {
		case 'US':
			return __( 'ZIP code' );
		default:
			return __( 'Postal Code' );
	}
};

const getStateSelectLabel = (
	countryCode: string,
	statesList: StatesListItem[] | undefined
): string => {
	switch ( countryCode ) {
		case 'CA':
			return __( 'Select Province' );
		default:
			if ( statesList && statesList.length > 0 ) {
				return __( 'Select State' );
			}
			return __( 'State' );
	}
};

export function RegionAddressFieldsets(
	statesList: StatesListItem[] | undefined,
	countryCode: string,
	asyncValidator: AsyncValidator
): Field< DomainContactDetails >[] {
	const stateLabel = getStateSelectLabel( countryCode, statesList );
	const stateElements =
		statesList?.map( ( state ) => ( { label: state.name, value: state.code } ) ) ?? [];
	const hasStates = stateElements.length > 0;

	const fields: Field< DomainContactDetails >[] = [
		{
			id: 'address1',
			label: __( 'Address' ),
			type: 'text',
			isValid: {
				required: true,
				minLength: ADDRESS_LINE_MIN_LENGTH,
				custom: createFieldAsyncValidator( 'address1', asyncValidator ),
			},
		},
		{
			id: 'address2',
			label: __( 'Address line 2' ),
			type: 'text',
			isValid: {
				minLength: ADDRESS_LINE_MIN_LENGTH,
				custom: createFieldAsyncValidator( 'address2', asyncValidator ),
			},
		},
		{
			id: 'city',
			label: __( 'City' ),
			type: 'text',
			isValid: {
				required: true,
				custom: createFieldAsyncValidator( 'city', asyncValidator ),
			},
		},
		{
			id: 'state',
			label: stateLabel,
			type: 'text',
			getValue: ( { item }: { item: DomainContactDetails } ) => item.state ?? '',
			// Without a forced combobox, DataForm renders a select below 10 elements,
			// and that select has no empty option: it shows the first state while
			// the value is still empty.
			...( hasStates
				? { Edit: 'combobox', elements: stateElements, placeholder: stateLabel }
				: {} ),
			// The form requires a State when the country has a states list. That rule
			// is a cross-field error in the form, not `required` here: useFormValidity
			// does not re-run a field's rules when only the states list changes. The
			// default `elements` rule is off for the same reason.
			isValid: {
				elements: false,
				custom: createFieldAsyncValidator( 'state', asyncValidator ),
			},
		},
		{
			id: 'postalCode',
			label: getPostalCodeLabel( countryCode ),
			type: 'text',
			isValid: {
				required: true,
				custom: createFieldAsyncValidator( 'postalCode', asyncValidator ),
			},
		},
	];

	return fields;
}

export function isEuOrUkAddressFormat( countryCode: string ): boolean {
	return (
		CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode ) ||
		CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode )
	);
}

export function RegionAddressFieldsLayout( {
	statesList,
	countryList,
	countryCode,
}: {
	statesList: StatesListItem[] | undefined;
	countryList: CountryListItem[] | undefined;
	countryCode: string;
} ) {
	const hasCountryStates = countryCode ? !! statesList?.length : false;
	const isMobileViewport = useViewportMatch( 'small', '<' );
	const arePostalCodesSupported = getCountryPostalCodeSupport( countryList ?? [], countryCode );

	if ( ! hasCountryStates ) {
		if ( CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode ) ) {
			return [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row' as const,
						alignment: 'start' as const,
					},
					children: [ ...( arePostalCodesSupported ? [ 'postalCode' ] : [] ), 'city' ],
				} as FormField,
			];
		}

		if ( CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode ) ) {
			return [
				'address1',
				'address2',
				{
					id: 'location-row',
					layout: {
						type: 'row' as const,
						alignment: 'start' as const,
					},
					children: [ 'city', ...( arePostalCodesSupported ? [ 'postalCode' ] : [] ) ],
				} as FormField,
			];
		}
	}

	return [
		'address1',
		'address2',
		{
			id: 'location-row',
			layout: {
				type: 'row' as const,
				alignment: 'start' as const,
			},
			children: isMobileViewport
				? [ 'city', 'state' ]
				: [ 'city', 'state', ...( arePostalCodesSupported ? [ 'postalCode' ] : [] ) ],
		} as FormField,
		...( isMobileViewport && arePostalCodesSupported ? [ 'postalCode' ] : [] ),
	];
}
