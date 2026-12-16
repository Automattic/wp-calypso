import { smsCountryCodesQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { ComboboxControl, Disabled } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { ValidatedInputControl, Stack } from '@wordpress/ui';
import type { ClipboardEventHandler } from 'react';

import './style.scss';

export type SecuritySMSNumber = {
	phoneNumber: string;
	countryCode: string;
	countryNumericCode: string;
};

export default function PhoneNumberInput( {
	data,
	onChange,
	isDisabled = false,
	customValidity,
	label,
	placeholder,
	maxLength,
	onPaste,
}: {
	data: SecuritySMSNumber;
	onChange: ( value: Partial< SecuritySMSNumber > ) => void;
	isDisabled?: boolean;
	customValidity?: {
		type: 'invalid';
		message: string;
	};
	label?: string;
	placeholder?: string;
	maxLength?: number;
	onPaste?: ClipboardEventHandler< HTMLInputElement >;
} ) {
	const { data: smsCountryCodes } = useSuspenseQuery( smsCountryCodesQuery() );
	const countryCodes =
		smsCountryCodes?.map( ( countryCode ) => ( {
			label: countryCode.name,
			value: countryCode.code,
		} ) ) ?? [];

	const onChangeCountryCode = ( value: string | null | undefined ) => {
		const countryCode = smsCountryCodes?.find( ( countryCode ) => countryCode.code === value );
		if ( ! countryCode ) {
			return;
		}

		return onChange( {
			...data,
			countryCode: countryCode.code,
			countryNumericCode: countryCode.numeric_code,
		} );
	};

	return (
		<Stack gap="lg" align="center" justify="space-between" className="phone-number-input">
			<div className="phone-number-input__country-code-input">
				<Disabled isDisabled={ isDisabled }>
					<ComboboxControl
						label={ __( 'Country code' ) }
						value={ data.countryCode ?? '' }
						options={ countryCodes }
						onChange={ onChangeCountryCode }
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
				</Disabled>
			</div>
			<div className="phone-number-input__phone-number-input">
				<ValidatedInputControl
					customValidity={ customValidity }
					type="tel"
					label={ label ?? __( 'Phone number' ) }
					placeholder={ placeholder }
					maxLength={ maxLength }
					onPaste={ onPaste }
					value={ data.phoneNumber ?? '' }
					onValueChange={ ( value ) => onChange( { ...data, phoneNumber: value } ) }
					disabled={ isDisabled }
				/>
			</div>
		</Stack>
	);
}
