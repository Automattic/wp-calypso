/**
 * Step 2 of signup-v3: the agency itself. Continuing checks for an agency with
 * the same URL first (see `useDuplicateAgencyCheck`).
 */
import { Button, CheckboxControl } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import Form from 'calypso/a8c-for-agencies/components/form';
import FormField from 'calypso/a8c-for-agencies/components/form/field';
import FormFooter from 'calypso/a8c-for-agencies/components/form/footer';
import { useCountriesAndStates } from 'calypso/a8c-for-agencies/sections/signup/agency-details-form/hooks/use-countries-and-states';
import FormSelect from 'calypso/components/forms/form-select';
import FormTextInput from 'calypso/components/forms/form-text-input';
import AgencyLogoField from '../components/agency-logo-field';
import AutoGrowTextarea from '../components/auto-grow-textarea';
import useDetailsStep from '../hooks/use-details-step';
import useDuplicateAgencyCheck, { InternalFlags } from '../hooks/use-duplicate-agency-check';
import {
	AGENCY_SIZE_OPTIONS,
	MANAGED_SITES_OPTIONS,
	getServicesOfferedOptions,
} from '../lib/options';
import type { DetailsField } from '../hooks/use-agency-details-validation';
import type { SignupContext } from '../hooks/use-signup-context';
import type { SignupData } from '../lib/signup-data';
import type { MutableRefObject } from 'react';

const REQUIRED_FIELDS: DetailsField[] = [ 'agencyName', 'agencyUrl', 'country', 'servicesOffered' ];

type Props = {
	initialData: SignupData;
	onContinue: ( data: SignupData, flags: InternalFlags ) => void;
	// Filled in with this step's current answers, so going back to an
	// earlier step (from the step header) keeps them.
	draftRef: MutableRefObject< ( () => Partial< SignupData > ) | null >;
	signupContext: SignupContext | null;
};

// Listed first in the country select. A guess at where most signups come from;
// check against real signup data.
const POPULAR_COUNTRIES = [ 'US', 'GB', 'CA', 'AU', 'IN' ];

export default function AboutAgencyStep( {
	initialData,
	onContinue,
	draftRef,
	signupContext,
}: Props ) {
	const translate = useTranslate();
	const { countryOptions } = useCountriesAndStates();
	// A few common countries first, then the full list (which repeats them).
	const popularCountries = POPULAR_COUNTRIES.map( ( code ) =>
		countryOptions.find( ( option ) => option.value === code )
	).filter( ( option ): option is ( typeof countryOptions )[ number ] => !! option );
	const { check, internalFlags, dialogs } = useDuplicateAgencyCheck( onContinue, signupContext );
	const { data, errors, update, onFieldChange, handleSubmit, formRef, isBusy } = useDetailsStep(
		initialData,
		REQUIRED_FIELDS,
		check
	);
	draftRef.current = () => data;

	const textField = ( field: 'agencyUrl', label: string ) => (
		<FormField error={ errors[ field ] } label={ label } labelFor={ field }>
			<FormTextInput
				id={ field }
				name={ field }
				value={ data[ field ] }
				onChange={ onFieldChange( field ) }
				placeholder={ label }
			/>
		</FormField>
	);

	return (
		<div ref={ formRef }>
			<Form
				className="a4a-signup-v3-step a4a-signup-v3-details"
				title={ translate( 'Now, tell us about your agency' ) }
				description={ translate( 'This helps us match you with the right benefits.' ) }
			>
				<FormField
					error={ errors.agencyName }
					label={ translate( 'Agency name' ) }
					labelFor="agencyName"
				>
					<div className="a4a-signup-v3-name-input">
						<AgencyLogoField
							url={ data.agencyUrl }
							logo={ data.agencyLogo ?? '' }
							onLogo={ ( src ) => update( 'agencyLogo', src ) }
						/>
						<FormTextInput
							id="agencyName"
							name="agencyName"
							value={ data.agencyName }
							onChange={ onFieldChange( 'agencyName' ) }
							placeholder={ translate( 'Agency name' ) }
						/>
					</div>
				</FormField>
				{ textField( 'agencyUrl', translate( 'Business URL' ) ) }

				<div className="a4a-signup-v3-full-row">
					<FormField
						error={ errors.country }
						label={ translate( 'Agency location' ) }
						labelFor="country"
					>
						{ /* A native select, not SearchableDropdown: its suggestion list
						renders in the page flow and pushes the whole form around. */ }
						<FormSelect id="country" value={ data.country } onChange={ onFieldChange( 'country' ) }>
							<option value="" disabled>
								{ translate( 'Select country' ) }
							</option>
							{ popularCountries.map( ( option ) => (
								<option key={ `popular-${ option.value }` } value={ option.value }>
									{ option.label }
								</option>
							) ) }
							{ popularCountries.length > 0 && <option disabled>──────────</option> }
							{ countryOptions.map( ( option ) => (
								<option key={ option.value } value={ option.value }>
									{ option.label }
								</option>
							) ) }
						</FormSelect>
					</FormField>
				</div>

				<FormField label={ translate( 'Team size' ) } labelFor="agencySize">
					<FormSelect
						id="agencySize"
						value={ data.agencySize }
						onChange={ onFieldChange( 'agencySize' ) }
					>
						{ AGENCY_SIZE_OPTIONS.map( ( option ) => (
							<option key={ option } value={ option }>
								{ translate( '%(count)s people', { args: { count: option } } ) }
							</option>
						) ) }
					</FormSelect>
				</FormField>

				<FormField label={ translate( 'Sites you manage' ) } labelFor="managedSites">
					<FormSelect
						id="managedSites"
						value={ data.managedSites }
						onChange={ onFieldChange( 'managedSites' ) }
					>
						{ MANAGED_SITES_OPTIONS.map( ( option ) => (
							<option key={ option } value={ option }>
								{ translate( '%(count)s sites', { args: { count: option } } ) }
							</option>
						) ) }
					</FormSelect>
				</FormField>

				<div className="a4a-signup-v3-full-row">
					<FormField error={ errors.servicesOffered } label={ translate( 'Services you offer' ) }>
						<ul className="a4a-signup-v3-checklist">
							{ getServicesOfferedOptions().map( ( option ) => (
								<li key={ option.value }>
									<CheckboxControl
										__nextHasNoMarginBottom
										label={ option.label }
										checked={ data.servicesOffered.includes( option.value ) }
										onChange={ ( checked ) =>
											update(
												'servicesOffered',
												checked
													? [ ...data.servicesOffered, option.value ]
													: data.servicesOffered.filter( ( v ) => v !== option.value )
											)
										}
									/>
								</li>
							) ) }
						</ul>
						{ data.servicesOffered.includes( 'other' ) && (
							<AutoGrowTextarea
								className="a4a-signup-v3-services-other"
								aria-label={ translate( 'Other services' ) }
								placeholder={ translate( 'What else do you offer?' ) }
								value={ data.servicesOther }
								onChange={ ( value ) => update( 'servicesOther', value ) }
								focusOnMount
							/>
						) }
					</FormField>
				</div>

				{ internalFlags && <div className="a4a-signup-v3-full-row">{ internalFlags }</div> }

				<FormFooter>
					<div className="a4a-signup-v3-step-actions">
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ handleSubmit }
							isBusy={ isBusy }
							disabled={ isBusy }
						>
							{ translate( 'Continue' ) }
						</Button>
					</div>
				</FormFooter>
			</Form>
			{ dialogs }
		</div>
	);
}
