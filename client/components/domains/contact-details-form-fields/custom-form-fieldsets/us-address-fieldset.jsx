import { localize } from 'i18n-calypso';
import { StateSelect, Input } from 'calypso/my-sites/domains/components/form';
import { getStateLabelText, getPostCodeLabelText, STATE_SELECT_TEXT } from './utils';

const noop = () => {};

const UsAddressFieldset = ( props ) => {
	const {
		getFieldProps = noop,
		translate,
		countryCode = 'US',
		contactDetailsErrors,
		arePostalCodesSupported = true,
	} = props;
	return (
		<div className="custom-form-fieldsets__address-fields us-address-fieldset">
			<Input
				label={ translate( 'City' ) }
				{ ...getFieldProps( 'city', { customErrorMessage: contactDetailsErrors?.city } ) }
			/>
			<StateSelect
				label={ getStateLabelText( countryCode ) }
				countryCode={ countryCode }
				selectText={ STATE_SELECT_TEXT[ countryCode ] }
				{ ...getFieldProps( 'state', {
					needsChildRef: true,
					customErrorMessage: contactDetailsErrors?.state,
				} ) }
			/>
			{ arePostalCodesSupported && (
				<Input
					label={ getPostCodeLabelText( countryCode ) }
					{ ...getFieldProps( 'postal-code', {
						customErrorMessage: contactDetailsErrors?.postalCode,
					} ) }
				/>
			) }
		</div>
	);
};

export default localize( UsAddressFieldset );
