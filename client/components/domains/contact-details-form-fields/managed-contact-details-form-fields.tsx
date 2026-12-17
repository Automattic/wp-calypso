import { countryListQuery } from '@automattic/api-queries';
import { camelCase } from '@automattic/js-utils';
import {
	tryToGuessPostalCodeFormat,
	getCountryPostalCodeSupport,
	CountryListItem,
} from '@automattic/wpcom-checkout';
import { useQuery } from '@tanstack/react-query';
import { Button, Notice } from '@wordpress/components';
import debugFactory from 'debug';
import { localize, LocalizeProps } from 'i18n-calypso';
import { Component } from 'react';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormPhoneMediaInput from 'calypso/components/forms/form-phone-media-input';
import FormSettingExplanation from 'calypso/components/forms/form-setting-explanation';
import InlineSupportLink from 'calypso/components/inline-support-link';
import { countries } from 'calypso/components/phone-input/data';
import { findCountryFromNumber, toIcannFormat } from 'calypso/components/phone-input/phone-number';
import CountrySelectMenu from 'calypso/my-sites/checkout/src/components/country-select-menu';
import {
	prepareDomainContactDetails,
	convertDomainContactDetailsToManagedContactDetails,
} from 'calypso/my-sites/checkout/src/types/wpcom-store-state';
import { Input } from 'calypso/my-sites/domains/components/form';
import useCountryStates from 'calypso/my-sites/domains/components/form/use-country-states';
import {
	CONTACT_DETAILS_FORM_FIELDS,
	CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES,
	CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES,
} from './custom-form-fieldsets/constants';
import RegionAddressFieldsets from './custom-form-fieldsets/region-address-fieldsets';
import { GSuiteFields } from './g-suite-fields';
import type {
	DomainContactDetails as DomainContactDetailsData,
	DomainContactDetailsExtra,
} from '@automattic/shopping-cart';
import type { DomainContactDetailsErrors, ManagedContactDetails } from '@automattic/wpcom-checkout';
import './style.scss';

const debug = debugFactory( 'calypso:managed-contact-details-form-fields' );

export interface FieldProps {
	labelClass: string;
	additionalClasses: string;
	disabled: boolean;
	isError: boolean;
	errorMessage:
		React.ReactElement | string | number | DomainContactDetailsErrors[ 'extra' ] | undefined;
	onChange: ( event: React.ChangeEvent< HTMLInputElement > ) => void;
	onBlur: () => void;
	value: string | DomainContactDetailsExtra | undefined;
	name: string;
	eventFormName: string | undefined;
}

export interface ManagedContactDetailsFormFieldsProps {
	eventFormName?: string;
	contactDetails: DomainContactDetailsData;
	contactDetailsErrors: DomainContactDetailsErrors;
	onContactDetailsChange: ( details: DomainContactDetailsData ) => void;
	getIsFieldDisabled: ( field: string ) => boolean;
	userCountryCode?: string;
	needsOnlyGoogleAppsDetails?: boolean;
	needsAlternateEmailForGSuite?: boolean;
	emailOnly?: boolean;
	isLoggedOutCart?: boolean;
	/**
	 * The signed-in user's email address and whether it is verified. When the contact
	 * email differs from it or it is unverified, the form reminds the user to confirm it.
	 */
	userEmail?: string;
	isUserEmailVerified?: boolean;
	/**
	 * Puts Organization behind a "Buying for a business?" link at the end of
	 * the form, instead of first.
	 */
	isOrganizationBehindLink?: boolean;
	/**
	 * With the organization behind its link: more fields for a business (a tax
	 * ID), under the organization and its notice when the link is opened.
	 */
	businessFields?: React.ReactNode;
	/**
	 * Open the business section even without an organization, e.g. for saved
	 * VAT details, so the fields in it (and what they send) are there. It
	 * can't be closed then: saved VAT details can't be removed in checkout.
	 */
	isBusinessOpen?: boolean;
	/**
	 * One field per row after the names, in the order name, email, country,
	 * address, phone, with a line under the phone saying why it's needed.
	 */
	isStackedLayout?: boolean;
	children?: React.ReactNode;
}

export interface ManagedContactDetailsFormFieldsConnectedProps {
	countryCode: string | undefined;
	hasCountryStates: boolean;
	countriesList: CountryListItem[] | null;
}

interface ManagedContactDetailsFormFieldsState {
	phoneCountryCode: string | undefined;
	hasEditedPhone: boolean;
	isOrganizationOpen: boolean;
}

export class ManagedContactDetailsFormFields extends Component<
	ManagedContactDetailsFormFieldsProps &
		ManagedContactDetailsFormFieldsConnectedProps &
		LocalizeProps,
	ManagedContactDetailsFormFieldsState
> {
	static defaultProps = {
		eventFormName: 'Domain contact details form',
		contactDetails: Object.fromEntries(
			CONTACT_DETAILS_FORM_FIELDS.map( ( field ) => [ field, '' ] )
		),
		getIsFieldDisabled: ( field: string ) => ( field ? false : false ),
		onContactDetailsChange: () => undefined,
		hasCountryStates: false,
		userCountryCode: 'US',
	};

	constructor(
		props: ManagedContactDetailsFormFieldsProps &
			ManagedContactDetailsFormFieldsConnectedProps &
			LocalizeProps
	) {
		super( props );
		this.state = {
			phoneCountryCode: this.props.countryCode || this.props.userCountryCode,
			hasEditedPhone: false,
			isOrganizationOpen: !! this.props.contactDetails.organization || !! this.props.isBusinessOpen,
		};
	}

	componentDidUpdate(
		previousProps: ManagedContactDetailsFormFieldsProps &
			ManagedContactDetailsFormFieldsConnectedProps &
			LocalizeProps
	) {
		// Prefilled details and saved VAT details can arrive after the form is
		// built: open the business section for them then too.
		const hasNewOrganization =
			! previousProps.contactDetails.organization && !! this.props.contactDetails.organization;
		const isNewlyBusiness = ! previousProps.isBusinessOpen && !! this.props.isBusinessOpen;
		if ( ! this.state.isOrganizationOpen && ( hasNewOrganization || isNewlyBusiness ) ) {
			this.setState( { isOrganizationOpen: true } );
		}
	}

	getPhoneCountryCode(): string | undefined {
		const { phone } = this.props.contactDetails;
		if ( ! this.state.hasEditedPhone && phone?.startsWith( '+' ) ) {
			const country = findCountryFromNumber( phone, this.state.phoneCountryCode );
			if ( country ) {
				return country.isoCode;
			}
		}
		return this.state.phoneCountryCode;
	}

	updateParentState = ( newData: DomainContactDetailsData ) => {
		this.props.onContactDetailsChange(
			formatDataForParent( {
				data: newData,
				phoneCountryCode: this.getPhoneCountryCode(),
				countryCode: this.props.countryCode,
				hasCountryStates: this.props.hasCountryStates,
			} )
		);
	};

	handleFieldChangeEvent = ( event: React.ChangeEvent< HTMLInputElement > ): void => {
		const { name, value } = event.target;
		this.handleFieldChange( name, value );
	};

	handleFieldChange = ( name: string, value: string ): void => {
		if ( name === 'country-code' && value && ! this.props.contactDetails.phone ) {
			this.setState( { phoneCountryCode: value }, () => {
				// We have to wait for the phoneCountryCode to be updated because it is
				// used by updateParentState.
				const updatedParentState: DomainContactDetailsData = {
					...this.props.contactDetails,
					[ camelCase( name ) ]: value,
				};
				this.updateParentState( updatedParentState );
			} );
			return;
		}

		const updatedParentState: DomainContactDetailsData = {
			...this.props.contactDetails,
			[ camelCase( name ) ]: value,
		};
		this.updateParentState( updatedParentState );
	};

	handlePhoneChange = ( {
		phoneNumber,
		countryCode,
	}: {
		phoneNumber: string;
		countryCode: string;
	} ): void => {
		if ( countries[ countryCode as keyof typeof countries ] ) {
			this.setState( { phoneCountryCode: countryCode, hasEditedPhone: true }, () => {
				// We have to wait for the phoneCountryCode to be updated because it is
				// used by updateParentState.
				const updatedParentState: DomainContactDetailsData = {
					...this.props.contactDetails,
					phone: phoneNumber,
				};
				this.updateParentState( updatedParentState );
			} );
			return;
		}

		this.setState( { hasEditedPhone: true } );
		const updatedParentState: DomainContactDetailsData = {
			...this.props.contactDetails,
			phone: phoneNumber,
		};
		this.updateParentState( updatedParentState );
	};

	getFieldProps = (
		name: string,
		{ customErrorMessage }: { customErrorMessage?: DomainContactDetailsErrors[ 'firstName' ] }
	) => {
		const { eventFormName, getIsFieldDisabled } = this.props;
		const camelName = camelCase( name );

		const value = this.props.contactDetails[ camelName as keyof DomainContactDetailsData ];

		return {
			labelClass: 'contact-details-form-fields__label',
			additionalClasses: 'contact-details-form-fields__field',
			disabled: getIsFieldDisabled( name ),
			isError: !! this.props.contactDetailsErrors[ camelName as keyof DomainContactDetailsErrors ],
			errorMessage:
				customErrorMessage ||
				this.props.contactDetailsErrors[ camelName as keyof DomainContactDetailsErrors ],
			onChange: this.handleFieldChangeEvent,
			onBlur: this.handleBlur( name ),
			value,
			name,
			eventFormName,
			// US ZIP codes are digits, so phones show the number pad for them.
			inputMode:
				this.props.isStackedLayout &&
				name === 'postal-code' &&
				this.props.contactDetails.countryCode === 'US'
					? 'numeric'
					: undefined,
		};
	};

	handleBlur = ( name: string ) => () => {
		const fieldName = camelCase( name ) as keyof DomainContactDetailsData;
		const updatedValue = this.props.contactDetails[ fieldName ];
		const sanitizedValue = typeof updatedValue === 'string' ? updatedValue.trim() : '';
		const updatedContactDetails = {
			...this.props.contactDetails,
			[ fieldName ]: sanitizedValue,
		};

		debug( 'reformatting postal code', updatedContactDetails.postalCode );
		updatedContactDetails.postalCode = tryToGuessPostalCodeFormat(
			updatedContactDetails.postalCode?.toUpperCase() ?? '',
			updatedContactDetails.countryCode
		);
		this.updateParentState( updatedContactDetails );
	};

	maybeDisplayEmailVerificationNotice = () => {
		if (
			this.props.contactDetails.email !== this.props.userEmail ||
			! this.props.isUserEmailVerified ||
			this.props.isLoggedOutCart
		) {
			return this.props.translate( 'Remember to confirm your email address' );
		}
	};

	createEmailField() {
		return (
			<Input
				label={ this.props.translate( 'Email' ) }
				// The redesign's stacked form drops this reminder, as its design does.
				description={
					this.props.isStackedLayout ? undefined : this.maybeDisplayEmailVerificationNotice()
				}
				labelClass="contact-details-form-fields__label"
				additionalClasses="contact-details-form-fields__field"
				disabled={ this.props.getIsFieldDisabled( 'email' ) }
				isError={ !! this.props.contactDetailsErrors.email }
				errorMessage={ this.props.contactDetailsErrors.email }
				onChange={ this.handleFieldChangeEvent }
				onBlur={ this.handleBlur( 'email' ) }
				value={ this.props.contactDetails.email }
				name="email"
				eventFormName={ this.props.eventFormName }
				// The stacked layout (the checkout redesign only): phones show the email
				// keyboard and browsers can fill it in. Validation is unchanged.
				inputMode={ this.props.isStackedLayout ? 'email' : undefined }
				autoComplete={ this.props.isStackedLayout ? 'email' : undefined }
			/>
		);
	}

	renderContactDetailsEmail() {
		return (
			<div className="contact-details-form-fields__contact-details">
				{ this.createEmailField() }
			</div>
		);
	}

	renderPhoneField() {
		return (
			<FormPhoneMediaInput
				label={ this.props.translate( 'Phone' ) }
				name="phone"
				enableStickyCountry={ false }
				value={ {
					phoneNumber: this.props.contactDetails.phone ?? '',
					countryCode:
						this.getPhoneCountryCode() ??
						this.props.contactDetails.countryCode ??
						this.props.countryCode ??
						'',
				} }
				disabled={ this.props.getIsFieldDisabled( 'phone' ) }
				errorMessage={ this.props.contactDetailsErrors.phone }
				isError={ !! this.props.contactDetailsErrors.phone }
				onChange={ this.handlePhoneChange }
				countriesList={ this.props.countriesList ?? [] }
				additionalClasses="contact-details-form-fields__field"
			/>
		);
	}

	renderCountryRow() {
		return (
			<div className="contact-details-form-fields__row">
				<div className="contact-details-form-fields__country">
					<CountrySelectMenu
						countriesList={ this.props.countriesList ?? [] }
						errorMessage={ this.props.contactDetailsErrors.countryCode }
						isDisabled={ this.props.getIsFieldDisabled( 'country-code' ) }
						isError={ !! this.props.contactDetailsErrors.countryCode }
						onChange={ ( event ) => {
							this.handleFieldChange( 'country-code', event.currentTarget.value );
						} }
						currentValue={ this.props.contactDetails.countryCode }
					/>
				</div>
			</div>
		);
	}

	renderContactDetailsEmailPhone() {
		if ( ! this.props.countriesList ) {
			return null;
		}

		return (
			<>
				<div className="contact-details-form-fields__row">
					{ this.createEmailField() }
					{ this.renderPhoneField() }
				</div>

				{ this.renderCountryRow() }
			</>
		);
	}

	/** Email, country, then the address and phone, one per row. */
	renderStackedContactDetails() {
		if ( ! this.props.countriesList ) {
			return null;
		}

		return (
			<>
				<div className="contact-details-form-fields__row">{ this.createEmailField() }</div>
				{ this.renderCountryRow() }
			</>
		);
	}

	getCountryPostalCodeSupport = ( countryCode: string ) =>
		this.props.countriesList?.length && countryCode
			? getCountryPostalCodeSupport( this.props.countriesList, countryCode )
			: false;

	renderContactDetailsFields() {
		const { hasCountryStates } = this.props;
		const countryCode = this.props.contactDetails.countryCode ?? '';
		const arePostalCodesSupported = this.getCountryPostalCodeSupport( countryCode );

		return (
			<div className="contact-details-form-fields__contact-details">
				{ ! this.props.isOrganizationBehindLink && this.renderOrganizationField() }

				{ this.props.isStackedLayout
					? this.renderStackedContactDetails()
					: this.renderContactDetailsEmailPhone() }

				{ countryCode && (
					<RegionAddressFieldsets
						arePostalCodesSupported={ arePostalCodesSupported }
						getFieldProps={ this.getFieldProps }
						countryCode={ countryCode }
						hasCountryStates={ hasCountryStates }
						contactDetailsErrors={ this.props.contactDetailsErrors }
					/>
				) }

				{ this.props.isStackedLayout && this.props.countriesList && (
					<div className="contact-details-form-fields__row">
						<div className="contact-details-form-fields__phone">
							{ this.renderPhoneField() }
							<FormSettingExplanation>
								{ this.props.translate(
									"Domain registries require a phone number. It won't be shown publicly."
								) }
							</FormSettingExplanation>
						</div>
					</div>
				) }

				{ this.props.isOrganizationBehindLink && this.renderOrganizationLink() }
			</div>
		);
	}

	renderOrganizationLink() {
		const { translate } = this.props;
		const { isOrganizationOpen } = this.state;
		return (
			<>
				<div className="contact-details-form-fields__row">
					<Button
						__next40pxDefaultSize
						variant="link"
						aria-expanded={ isOrganizationOpen }
						disabled={ isOrganizationOpen && !! this.props.isBusinessOpen }
						onClick={ () => {
							// Closing clears it, so an organization isn't sent while hidden.
							if ( isOrganizationOpen ) {
								this.handleFieldChange( 'organization', '' );
							}
							this.setState( { isOrganizationOpen: ! isOrganizationOpen } );
						} }
					>
						{ isOrganizationOpen
							? translate( 'Not buying for a business' )
							: translate( 'Buying for a business?' ) }
					</Button>
				</div>
				{ isOrganizationOpen && (
					<div className="contact-details-form-fields__business">
						<div className="contact-details-form-fields__row">
							{ this.renderOrganizationInput( { hasNotice: false } ) }
						</div>
						{ this.renderOrganizationNotice() }
						{ this.props.businessFields && (
							<div className="contact-details-form-fields__business-tax">
								{ this.props.businessFields }
							</div>
						) }
					</div>
				) }
			</>
		);
	}

	renderOrganizationField() {
		return (
			<div className="contact-details-form-fields__row">
				{ this.renderOrganizationInput( { hasNotice: true } ) }
			</div>
		);
	}

	renderOrganizationNotice() {
		const { translate } = this.props;
		if ( ! this.props.contactDetails.organization ) {
			return null;
		}
		return (
			<Notice status="warning" isDismissible={ false }>
				{ translate(
					'By completing the organization field, you agree that the listed organization will be considered the legal domain owner and that this information will be publicly visible. You can choose to hide it using {{a}}privacy protection{{/a}}.',
					{
						components: {
							a: (
								<InlineSupportLink
									supportContext="domain-registrations-and-privacy"
									showIcon={ false }
								/>
							),
						},
					}
				) }
			</Notice>
		);
	}

	renderOrganizationInput( { hasNotice }: { hasNotice: boolean } ) {
		const { translate } = this.props;
		// The stacked layout (Variant 1) names it, with no placeholder.
		const label = this.props.isStackedLayout
			? translate( 'Organization name {{optional}}(optional){{/optional}}', {
					components: { optional: <span className="contact-details-form-fields__optional" /> },
				} )
			: translate( 'Organization' );
		return (
			<Input
				label={ label }
				labelClass="contact-details-form-fields__label"
				additionalClasses="contact-details-form-fields__field"
				disabled={ this.props.getIsFieldDisabled( 'organization' ) }
				isError={ !! this.props.contactDetailsErrors.organization }
				errorMessage={ this.props.contactDetailsErrors.organization }
				onChange={ this.handleFieldChangeEvent }
				onBlur={ this.handleBlur( 'organization' ) }
				value={ this.props.contactDetails.organization }
				name="organization"
				placeholder={ this.props.isStackedLayout ? '' : translate( 'Organization (optional)' ) }
				description={ hasNotice ? this.renderOrganizationNotice() : undefined }
			/>
		);
	}

	renderAlternateEmailFieldForGSuite() {
		return (
			<div className="contact-details-form-fields__row">
				<Input
					label={ this.props.translate( 'Alternate email address' ) }
					description={
						this.props.isLoggedOutCart
							? this.props.translate( "You'll use this email address to access your account later" )
							: undefined
					}
					labelClass="contact-details-form-fields__label"
					additionalClasses="contact-details-form-fields__field"
					disabled={ this.props.getIsFieldDisabled( 'email' ) }
					isError={ !! this.props.contactDetailsErrors.email }
					errorMessage={ this.props.contactDetailsErrors.email }
					onChange={ this.handleFieldChangeEvent }
					onBlur={ this.handleBlur( 'email' ) }
					value={ this.props.contactDetails.email }
					name="email"
					eventFormName={ this.props.eventFormName }
				/>
			</div>
		);
	}

	renderFullForm() {
		return (
			<>
				<div className="contact-details-form-fields__row">
					<Input
						label={ this.props.translate( 'First name' ) }
						labelClass="contact-details-form-fields__label"
						additionalClasses="contact-details-form-fields__field"
						disabled={ this.props.getIsFieldDisabled( 'first-name' ) }
						isError={ !! this.props.contactDetailsErrors.firstName }
						errorMessage={ this.props.contactDetailsErrors.firstName }
						onChange={ this.handleFieldChangeEvent }
						onBlur={ this.handleBlur( 'first-name' ) }
						value={ this.props.contactDetails.firstName }
						name="first-name"
						eventFormName={ this.props.eventFormName }
					/>
					<Input
						label={ this.props.translate( 'Last name' ) }
						labelClass="contact-details-form-fields__label"
						additionalClasses="contact-details-form-fields__field"
						disabled={ this.props.getIsFieldDisabled( 'last-name' ) }
						isError={ !! this.props.contactDetailsErrors.lastName }
						errorMessage={ this.props.contactDetailsErrors.lastName }
						onChange={ this.handleFieldChangeEvent }
						onBlur={ this.handleBlur( 'last-name' ) }
						value={ this.props.contactDetails.lastName }
						name="last-name"
						eventFormName={ this.props.eventFormName }
					/>
				</div>
				{ this.props.needsAlternateEmailForGSuite && this.renderAlternateEmailFieldForGSuite() }

				{ this.props.needsOnlyGoogleAppsDetails
					? this.renderGoogleAppsDetails()
					: this.renderContactDetailsFields() }

				{ this.props.children && (
					<div className="contact-details-form-fields__extra-fields">{ this.props.children }</div>
				) }
			</>
		);
	}

	renderGoogleAppsDetails = () => {
		if ( ! this.props.countriesList ) {
			return null;
		}

		// Convert this.props.contactDetails (DomainContactDetails) back into
		// ManagedContactDetails, originally changed by
		// `prepareDomainContactDetails()` back up in ContactDetailsContainer.
		const managedContactInfo = convertDomainContactDetailsToManagedContactDetails(
			this.props.contactDetails,
			this.props.contactDetailsErrors
		);

		// Convert the ManagedContactDetails back to DomainContactDetails for the update.
		const onChange = ( updatedManagedContactInfo: ManagedContactDetails ) => {
			this.props.onContactDetailsChange( prepareDomainContactDetails( updatedManagedContactInfo ) );
		};

		return (
			<GSuiteFields
				taxInfo={ managedContactInfo }
				countriesList={ this.props.countriesList }
				onChange={ onChange }
				isDisabled={ this.props.getIsFieldDisabled( 'country-code' ) }
			/>
		);
	};

	render() {
		const { emailOnly } = this.props;

		return (
			<FormFieldset className="contact-details-form-fields">
				{ emailOnly && this.renderContactDetailsEmail() }
				{ ! emailOnly && this.renderFullForm() }
			</FormFieldset>
		);
	}
}

const LocalizedManagedContactDetailsFormFields = localize( ManagedContactDetailsFormFields );

export default function ManagedContactDetailsFormFieldsWithCountries(
	props: ManagedContactDetailsFormFieldsProps
) {
	const countryCode = props.contactDetails.countryCode;
	const { data: countriesList = null } = useQuery( countryListQuery() );
	const hasCountryStates = !! useCountryStates( countryCode )?.length;
	return (
		<LocalizedManagedContactDetailsFormFields
			{ ...props }
			countryCode={ countryCode }
			countriesList={ countriesList }
			hasCountryStates={ hasCountryStates }
		/>
	);
}

function formatDataForParent( {
	data,
	countryCode,
	phoneCountryCode,
	hasCountryStates,
}: {
	data: DomainContactDetailsData;
	countryCode: string | undefined;
	phoneCountryCode: string | undefined;
	hasCountryStates: boolean;
} ): DomainContactDetailsData {
	let state = data.state;

	// domains registered according to ancient validation rules may have state set even though not required
	if (
		! hasCountryStates &&
		countryCode &&
		( CHECKOUT_EU_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode ) ||
			CHECKOUT_UK_ADDRESS_FORMAT_COUNTRY_CODES.includes( countryCode ) )
	) {
		state = '';
	}

	const fax = '';

	return {
		...data,
		fax,
		state,
		phone: data.phone
			? toIcannFormat( data.phone, countries[ phoneCountryCode as keyof typeof countries ] )
			: '',
	};
}
