import {
	isDomainProduct,
	isDomainTransfer,
	isDomainMapping,
	getDomain,
} from '@automattic/calypso-products';
import { localizeUrl } from '@automattic/i18n-utils';
import { useShoppingCart } from '@automattic/shopping-cart';
import { Field, styled } from '@automattic/wpcom-checkout';
import { useTranslate } from 'i18n-calypso';
import { Fragment, useRef } from 'react';
import isAkismetCheckout from 'calypso/lib/akismet/is-akismet-checkout';
import isJetpackCheckout from 'calypso/lib/jetpack/is-jetpack-checkout';
import {
	useCheckoutCartKey,
	useCheckoutReturnUrls,
} from 'calypso/my-sites/checkout/src/hooks/use-checkout-host';
import {
	contactDetailsActions,
	useContactDetails,
	vatDetailsInFormStore,
} from '../lib/checkout-stores';
import { validateLoggedOutEmailOnBlur } from '../lib/contact-validation';
import { useValueStore } from '../lib/value-store';
import {
	prepareDomainContactDetails,
	prepareDomainContactDetailsErrors,
	isValid,
} from '../types/wpcom-store-state';
import { useCheckoutRedesignIdeas } from './checkout-redesign/ideas-context';
import DomainContactDetails from './domain-contact-details';
import TaxFields from './tax-fields';
import type { DomainContactDetails as DomainContactDetailsData } from '@automattic/shopping-cart';
import type {
	CountryListItem,
	ContactDetailsType,
	ManagedContactDetails,
} from '@automattic/wpcom-checkout';

const ContactDetailsFormDescription = styled.p`
	font-size: 14px;
	color: ${ ( props ) => props.theme.colors.textColor };
	margin: 0 0 16px;
`;

const NewAccountCreationDisclaimer = styled.p`
	font-size: 12px;
	color: ${ ( props ) => props.theme.colors.textColorLight };
	margin: 16px 0 0;
`;

export default function ContactDetailsContainer( {
	contactDetailsType,
	contactInfo,
	countriesList,
	shouldShowContactDetailsValidationErrors,
	isDisabled,
	isLoggedOutCart,
}: {
	contactDetailsType: Exclude< ContactDetailsType, 'none' >;
	contactInfo: ManagedContactDetails;
	countriesList: CountryListItem[];
	shouldShowContactDetailsValidationErrors: boolean;
	isDisabled: boolean;
	isLoggedOutCart: boolean;
} ) {
	const translate = useTranslate();
	const { isSignup } = useCheckoutRedesignIdeas();
	const cartKey = useCheckoutCartKey();
	const { responseCart } = useShoppingCart( cartKey );
	const domainNames: string[] = responseCart.products
		.filter( ( product ) => isDomainProduct( product ) || isDomainTransfer( product ) )
		.filter( ( product ) => ! isDomainMapping( product ) )
		.map( getDomain );

	const vatDetails = useValueStore( vatDetailsInFormStore );
	const { email } = useContactDetails();

	const handleIsForBusinessChange = ( newValue: boolean ): void => {
		vatDetailsInFormStore.set( {
			...vatDetails,
			isForBusiness: newValue,
		} );
	};

	const {
		updateDomainContactFields,
		updateTaxFields,
		updateEmail,
		applyDomainContactValidationResults,
	} = contactDetailsActions;
	const { getCheckoutUrl } = useCheckoutReturnUrls();
	const latestEmailRef = useRef( email?.value ?? '' );
	latestEmailRef.current = email?.value ?? '';
	const contactDetails = prepareDomainContactDetails( contactInfo );
	const contactDetailsErrors = prepareDomainContactDetailsErrors( contactInfo );
	const onChangeContactInfo = ( newInfo: ManagedContactDetails ) => {
		updateTaxFields( newInfo );
	};

	const updateDomainContactRelatedData = ( details: DomainContactDetailsData ) => {
		updateDomainContactFields( details );
	};

	// Check if we're in A4A express checkout (siteless checkout with logged out cart)
	const isA4AExpressCheckout =
		isLoggedOutCart &&
		responseCart.products.some( ( product ) => product.extra?.isA4ASitelessCheckout );

	// Disable email field if we're in A4A express checkout and email is already set (from referral)
	const isEmailDisabledForA4A = !! (
		isA4AExpressCheckout &&
		contactDetails.email &&
		contactDetails.email.trim() !== ''
	);

	switch ( contactDetailsType ) {
		case 'domain':
			return (
				<Fragment>
					<DomainContactDetails
						domainNames={ domainNames }
						contactDetails={ contactDetails }
						contactDetailsErrors={ contactDetailsErrors }
						updateDomainContactFields={ updateDomainContactRelatedData }
						shouldShowContactDetailsValidationErrors={ shouldShowContactDetailsValidationErrors }
						isDisabled={ isDisabled }
						isLoggedOutCart={ isLoggedOutCart }
					/>
				</Fragment>
			);

		case 'gsuite':
			return (
				<DomainContactDetails
					domainNames={ domainNames }
					contactDetails={ contactDetails }
					contactDetailsErrors={ contactDetailsErrors }
					updateDomainContactFields={ updateDomainContactFields }
					shouldShowContactDetailsValidationErrors={ shouldShowContactDetailsValidationErrors }
					isDisabled={ isDisabled }
					isLoggedOutCart={ isLoggedOutCart }
				/>
			);

		default:
			return (
				<Fragment>
					<ContactDetailsFormDescription>
						{ isSignup
							? translate( 'We ask for this to help prevent fraud.' )
							: translate( 'Entering your billing information helps us prevent fraud.' ) }
					</ContactDetailsFormDescription>

					{ isLoggedOutCart && (
						<Field
							id="email"
							type="email"
							label={ String( translate( 'Email' ) ) }
							disabled={ isDisabled || isEmailDisabledForA4A }
							value={ contactDetails.email ?? '' }
							onChange={ ( value ) => {
								updateEmail( value );
							} }
							onBlur={ async ( value ) => {
								await validateLoggedOutEmailOnBlur(
									value,
									translate,
									( errors ) => {
										if ( latestEmailRef.current === value ) {
											applyDomainContactValidationResults( errors );
										}
									},
									getCheckoutUrl
								);
							} }
							autoComplete="email"
							isError={ email?.isTouched && ! isValid( email ) }
							errorMessage={ email?.errors[ 0 ] || '' }
							description={ String(
								translate( "You'll use this email address to access your account later" )
							) }
						/>
					) }

					<TaxFields
						section="contact"
						taxInfo={ contactInfo }
						onChange={ onChangeContactInfo }
						allowIsForBusinessUseCheckbox
						handleIsForBusinessChange={ handleIsForBusinessChange }
						isForBusinessValue={ vatDetails?.isForBusiness ?? false }
						countriesList={ countriesList }
						isDisabled={ isDisabled }
						allowVat
					/>
					{ /* For Jetpack and Akismet - we want to inform users that by continuing checkout process they create WordPress.com account */ }
					{ ( isJetpackCheckout() || isAkismetCheckout() ) && isLoggedOutCart && (
						<NewAccountCreationDisclaimer>
							{ translate(
								'%(serviceName)s is powered by WordPress.com. If you don’t already have a WordPress.com account, checking out below will create one for you with this email address. Accounts are subject to the {{tosLink}}Terms of Service{{/tosLink}} and {{ppLink}}Privacy Policy{{/ppLink}}.',
								{
									components: {
										tosLink: (
											<a
												href={ localizeUrl( 'https://automattic.com/tos/' ) }
												target="_blank"
												rel="noreferrer"
											/>
										),
										ppLink: (
											<a
												href={ localizeUrl( 'https://automattic.com/privacy' ) }
												target="_blank"
												rel="noreferrer"
											/>
										),
									},
									args: {
										serviceName: isJetpackCheckout() ? 'Jetpack' : 'Akismet',
									},
								}
							) }
						</NewAccountCreationDisclaimer>
					) }
				</Fragment>
			);
	}
}
