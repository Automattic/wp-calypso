import { localize } from 'i18n-calypso';
import { Input } from 'calypso/my-sites/domains/components/form';

const noop = () => {};

const UkAddressFieldset = ( props ) => {
	const {
		getFieldProps = noop,
		translate,
		contactDetailsErrors,
		arePostalCodesSupported = true,
	} = props;
	return (
		<div className="custom-form-fieldsets__address-fields uk-address-fieldset">
			<Input
				label={ translate( 'City' ) }
				{ ...getFieldProps( 'city', { customErrorMessage: contactDetailsErrors?.city } ) }
			/>
			{ arePostalCodesSupported && (
				<Input
					label={ translate( 'Postal Code' ) }
					{ ...getFieldProps( 'postal-code', {
						customErrorMessage: contactDetailsErrors?.postalCode,
					} ) }
				/>
			) }
		</div>
	);
};

export default localize( UkAddressFieldset );
