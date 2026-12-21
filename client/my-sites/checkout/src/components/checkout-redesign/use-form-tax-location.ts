import { useShoppingCart } from '@automattic/shopping-cart';
import {
	getContactDetailsType,
	getCountryPostalCodeSupport,
	getCountryTaxRequirements,
	isValidPostalCode,
} from '@automattic/wpcom-checkout';
import { useCheckoutCartKey } from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import useCountryList, {
	isVatSupported,
} from 'calypso/my-sites/checkout/src/hooks/use-country-list';
import {
	useContactDetails,
	vatDetailsInFormStore,
} from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import { getCartLocationFromContactDetails } from 'calypso/my-sites/checkout/src/lib/update-cart-contact-details-for-checkout';
import { createValueStore, useValueStore } from 'calypso/my-sites/checkout/src/lib/value-store';
import type { ResponseCart, TaxLocationUpdate } from '@automattic/shopping-cart';
import type { CountryListItem } from '@automattic/wpcom-checkout';

const toCode = ( value?: string ) => ( value ?? '' ).trim().toUpperCase();
const toText = ( value?: string ) => ( value ?? '' ).trim().toLowerCase();
// The server may add or drop the space or dash in a postal code, and keeps
// only the first five digits of a US ZIP+4.
const toPostalCode = ( value: string | undefined, countryCode: string ) => {
	const postalCode = toCode( value ).replace( /[^A-Z0-9]/g, '' );
	return countryCode === 'US' ? postalCode.slice( 0, 5 ) : postalCode;
};

/**
 * Whether the location has everything the country's tax is worked out from:
 * a valid postal code where the country has them, and the state, city or
 * address where its tax needs them.
 */
export function isTaxLocationComplete(
	countries: CountryListItem[],
	location: TaxLocationUpdate
): boolean {
	const countryCode = toCode( location.countryCode );
	if ( ! countryCode || ! countries.length ) {
		return false;
	}
	if ( getCountryPostalCodeSupport( countries, countryCode ) ) {
		const postalCode = toCode( location.postalCode );
		const firstPart = countryCode === 'US' ? postalCode.split( '-' )[ 0 ] : postalCode;
		if ( ! isValidPostalCode( firstPart, countryCode ) ) {
			return false;
		}
	}
	const needs = getCountryTaxRequirements( countries, countryCode );
	return (
		( ! needs.subdivision || !! toCode( location.subdivisionCode ) ) &&
		( ! needs.city || !! toText( location.city ) ) &&
		( ! needs.address || !! toText( location.address ) )
	);
}

/**
 * Whether the cart's tax was worked out from this location, comparing only
 * what the tax depends on.
 */
export function isCartTaxFromLocation(
	responseCart: ResponseCart,
	countries: CountryListItem[],
	location: TaxLocationUpdate
): boolean {
	const cartLocation = responseCart.tax?.location ?? {};
	const countryCode = toCode( location.countryCode );
	if ( ! countryCode || toCode( cartLocation.country_code ) !== countryCode ) {
		return false;
	}
	const needs = getCountryTaxRequirements( countries, countryCode );
	return (
		toPostalCode( cartLocation.postal_code, countryCode ) ===
			toPostalCode( location.postalCode, countryCode ) &&
		( ! needs.subdivision ||
			toCode( cartLocation.subdivision_code ) === toCode( location.subdivisionCode ) ) &&
		( ! needs.city || toText( cartLocation.city ) === toText( location.city ) ) &&
		( ! needs.address || toText( cartLocation.address ) === toText( location.address ) )
	);
}

/**
 * What a tax location sends that the tax can depend on, as one comparable key.
 */
export function getTaxLocationKey( location: TaxLocationUpdate ): string {
	return JSON.stringify(
		[
			location.countryCode,
			location.postalCode,
			location.subdivisionCode,
			location.city,
			location.address,
			location.organization,
		].map( ( value ) => value ?? '' )
	);
}

export function getCartLocationKey( responseCart: ResponseCart ): string {
	return JSON.stringify( responseCart.tax?.location ?? {} );
}

/**
 * The last complete location sent to the cart and the cart location it came
 * back as. The server may tidy an address or city its own way, so a cart that
 * still holds what that send returned counts as having the form's tax.
 */
const cartTaxSourceStore = createValueStore< { formKey: string; cartKey: string } | null >( null );

export function recordCartTaxSource( location: TaxLocationUpdate, responseCart: ResponseCart ) {
	cartTaxSourceStore.set( {
		formKey: getTaxLocationKey( location ),
		cartKey: getCartLocationKey( responseCart ),
	} );
}

/**
 * The tax location for the details in the form, as Pay would send it, with the
 * cart's own VAT ID while the form has one: a new one is checked and saved only
 * when Pay is pressed. `isCurrent` is whether the cart's tax already comes from
 * it, so the total includes the tax the shopper will pay.
 */
export function useFormTaxLocation() {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const countries = useCountryList();
	const contactDetails = useContactDetails();
	const vatDetailsInForm = useValueStore( vatDetailsInFormStore );
	const taxSource = useValueStore( cartTaxSourceStore );
	const cartLocation = responseCart.tax?.location;
	const formCountry = contactDetails.countryCode?.value ?? '';
	const cartCountry = cartLocation?.country_code ?? '';
	// Until the VAT form has its saved details (Northern Ireland's XI, say), a
	// cart in a tax country of the form's country is in that country.
	const isCartInFormCountry =
		! vatDetailsInForm.country &&
		!! cartCountry &&
		cartCountry !== formCountry &&
		countries.some(
			( country ) =>
				country.code === formCountry &&
				isVatSupported( country ) &&
				country.tax_country_codes.includes( cartCountry )
		);
	const hasVatId = !! vatDetailsInForm.id;
	const location = getCartLocationFromContactDetails( countries, responseCart, contactDetails, {
		...vatDetailsInForm,
		...( isCartInFormCountry && { country: cartCountry } ),
		id: hasVatId ? cartLocation?.vat_id : '',
		isForBusiness: hasVatId ? cartLocation?.is_for_business : false,
	} );
	const isComplete = !! location && isTaxLocationComplete( countries, location );
	const isCurrent =
		isComplete &&
		( isCartTaxFromLocation( responseCart, countries, location ) ||
			( taxSource?.formKey === getTaxLocationKey( location ) &&
				taxSource.cartKey === getCartLocationKey( responseCart ) ) );
	return { location, isComplete, isCurrent };
}

/**
 * Whether the total doesn't yet include tax for the address in the form: it's
 * incomplete, or the cart hasn't caught up with it.
 */
export function useIsTaxPending(): boolean {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const { isCurrent } = useFormTaxLocation();
	return getContactDetailsType( responseCart ) !== 'none' && ! isCurrent;
}
