import { useShoppingCart } from '@automattic/shopping-cart';
import { Fragment } from 'react';
import ManagedContactDetailsFormFields from 'calypso/components/domains/contact-details-form-fields/managed-contact-details-form-fields';
import RegistrantExtraInfoCaForm from 'calypso/components/domains/registrant-extra-info/ca-form';
import RegistrantExtraInfoEsForm from 'calypso/components/domains/registrant-extra-info/es-form';
import RegistrantExtraInfoFrForm from 'calypso/components/domains/registrant-extra-info/fr-form';
import RegistrantExtraInfoInForm from 'calypso/components/domains/registrant-extra-info/in-form';
import RegistrantExtraInfoUkForm from 'calypso/components/domains/registrant-extra-info/uk-form';
import {
	hasGoogleApps,
	hasDomainRegistration,
	hasTransferProduct,
} from 'calypso/lib/cart-values/cart-items';
import { getTopLevelOfTld } from 'calypso/lib/domains';
import {
	useCheckoutCartKey,
	useCheckoutUser,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import useCountryList from 'calypso/my-sites/checkout/src/hooks/use-country-list';
import { useCheckoutRedesignIdeas } from './checkout-redesign/ideas-context';
import { VatForm, isVatSupportedForCountry, useSavedVatDetails } from './vat-form';
import type { DomainContactDetails as DomainContactDetailsData } from '@automattic/shopping-cart';
import type { DomainContactDetailsErrors } from '@automattic/wpcom-checkout';

export default function DomainContactDetails( {
	domainNames,
	contactDetails,
	contactDetailsErrors,
	updateDomainContactFields,
	shouldShowContactDetailsValidationErrors,
	isDisabled,
	isLoggedOutCart,
	emailOnly,
}: {
	domainNames: string[];
	contactDetails: DomainContactDetailsData;
	contactDetailsErrors: DomainContactDetailsErrors;
	updateDomainContactFields: ( details: DomainContactDetailsData ) => void;
	shouldShowContactDetailsValidationErrors: boolean;
	isDisabled: boolean;
	isLoggedOutCart: boolean;
	emailOnly?: boolean;
} ) {
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const user = useCheckoutUser();
	const needsOnlyGoogleAppsDetails =
		hasGoogleApps( responseCart ) &&
		! hasDomainRegistration( responseCart ) &&
		! hasTransferProduct( responseCart );
	const getIsFieldDisabled = () => isDisabled;
	const { hasRedesignCopy } = useCheckoutRedesignIdeas();
	// Saved VAT details only reach the cart through the VatForm, which sits in
	// the business section here, so that section opens for them where they apply.
	const vatDetails = useSavedVatDetails();
	const countries = useCountryList();
	const hasSavedVatForCountry =
		Boolean( vatDetails.id ) &&
		!! contactDetails.countryCode &&
		isVatSupportedForCountry( countries, contactDetails.countryCode );
	const needsAlternateEmailForGSuite = needsOnlyGoogleAppsDetails;
	const tlds = getAllTopLevelTlds( domainNames );

	return (
		<Fragment>
			<ManagedContactDetailsFormFields
				needsOnlyGoogleAppsDetails={ needsOnlyGoogleAppsDetails }
				needsAlternateEmailForGSuite={ needsAlternateEmailForGSuite }
				contactDetails={ contactDetails }
				contactDetailsErrors={
					shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
				}
				onContactDetailsChange={ updateDomainContactFields }
				getIsFieldDisabled={ getIsFieldDisabled }
				isLoggedOutCart={ isLoggedOutCart }
				userEmail={ user?.email }
				isUserEmailVerified={ user?.email_verified ?? false }
				emailOnly={ emailOnly }
				isOrganizationBehindLink={ hasRedesignCopy }
				isBusinessOpen={ hasRedesignCopy && hasSavedVatForCountry }
				isStackedLayout={ hasRedesignCopy }
				businessFields={
					hasRedesignCopy && (
						<VatForm
							variant="embedded"
							section="domain-contact-form"
							isDisabled={ isDisabled }
							countryCode={ contactDetails.countryCode }
							organization={ contactDetails.organization }
							address={ [
								contactDetails.address1,
								contactDetails.address2,
								contactDetails.city,
								contactDetails.state,
								contactDetails.postalCode,
							]
								.filter( Boolean )
								.join( ', ' ) }
						/>
					)
				}
			/>
			{ tlds.includes( 'ca' ) && (
				<RegistrantExtraInfoCaForm
					contactDetails={ contactDetails }
					ccTldDetails={ contactDetails?.extra?.ca ?? {} }
					onContactDetailsChange={ updateDomainContactFields }
					contactDetailsValidationErrors={
						shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
					}
				/>
			) }
			{ tlds.includes( 'uk' ) && (
				<RegistrantExtraInfoUkForm
					contactDetails={ contactDetails }
					ccTldDetails={ contactDetails?.extra?.uk ?? {} }
					onContactDetailsChange={ updateDomainContactFields }
					contactDetailsValidationErrors={
						shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
					}
				/>
			) }
			{ tlds.includes( 'fr' ) && (
				<RegistrantExtraInfoFrForm
					contactDetails={ contactDetails }
					ccTldDetails={ contactDetails?.extra?.fr ?? {} }
					onContactDetailsChange={ updateDomainContactFields }
					contactDetailsValidationErrors={
						shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
					}
				/>
			) }
			{ tlds.includes( 'in' ) && (
				<RegistrantExtraInfoInForm
					contactDetails={ contactDetails }
					ccTldDetails={ contactDetails?.extra?.in ?? {} }
					onContactDetailsChange={ updateDomainContactFields }
					contactDetailsValidationErrors={
						shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
					}
				/>
			) }
			{ tlds.includes( 'es' ) && (
				<RegistrantExtraInfoEsForm
					contactDetails={ contactDetails }
					ccTldDetails={ contactDetails?.extra?.es ?? {} }
					domainNames={ domainNames.filter(
						( domainName ) => getTopLevelOfTld( domainName ) === 'es'
					) }
					onContactDetailsChange={ updateDomainContactFields }
					contactDetailsValidationErrors={
						shouldShowContactDetailsValidationErrors ? contactDetailsErrors : {}
					}
				/>
			) }
			{ /* Variant 1 asks for the tax ID inside "Buying for a business?" above. */ }
			{ ! hasRedesignCopy && (
				<VatForm
					section="domain-contact-form"
					isDisabled={ isDisabled }
					countryCode={ contactDetails.countryCode }
				/>
			) }
		</Fragment>
	);
}

DomainContactDetails.defaultProps = { emailOnly: false };

function getAllTopLevelTlds( domainNames: string[] ): string[] {
	return Array.from( new Set( domainNames.map( getTopLevelOfTld ) ) ).sort();
}
