/**
 * Step 1 of signup-v3: who's signing up.
 */
import { Button, ExternalLink } from '@wordpress/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import Form from 'calypso/a8c-for-agencies/components/form';
import FormField from 'calypso/a8c-for-agencies/components/form/field';
import FormFooter from 'calypso/a8c-for-agencies/components/form/footer';
import QuerySmsCountries from 'calypso/components/data/query-countries/sms';
import FormPhoneInput from 'calypso/components/forms/form-phone-input';
import FormSelect from 'calypso/components/forms/form-select';
import FormTextInput from 'calypso/components/forms/form-text-input';
import { useGetSupportedSMSCountries } from 'calypso/jetpack-cloud/sections/agency-dashboard/downtime-monitoring/contact-editor/hooks';
import useDetailsStep from '../hooks/use-details-step';
import { getUserTypeOptions } from '../lib/options';
import type { DetailsField } from '../hooks/use-agency-details-validation';
import type { SignupData } from '../lib/signup-data';

const REQUIRED_FIELDS: DetailsField[] = [ 'firstName', 'lastName', 'email', 'phoneNumber' ];

type Props = {
	initialData: SignupData;
	onContinue: ( data: SignupData ) => void;
};

export default function AboutYouStep( { initialData, onContinue }: Props ) {
	const translate = useTranslate();
	const smsCountries = useGetSupportedSMSCountries();
	const { data, errors, update, onFieldChange, handleSubmit, formRef, isBusy } = useDetailsStep(
		initialData,
		REQUIRED_FIELDS,
		onContinue
	);

	const textField = ( field: 'firstName' | 'lastName' | 'email', label: string, type = 'text' ) => (
		<FormField error={ errors[ field ] } label={ label } labelFor={ field }>
			<FormTextInput
				id={ field }
				name={ field }
				type={ type }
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
				title={ translate( 'First, tell us about you' ) }
				description={ translate( 'Signing up is free and takes less than a minute.' ) }
			>
				{ textField( 'firstName', translate( 'First name' ) ) }
				{ textField( 'lastName', translate( 'Last name' ) ) }
				{ textField( 'email', translate( 'Work email' ), 'email' ) }

				<div className="a4a-signup-v3-phone">
					{ smsCountries.length === 0 && <QuerySmsCountries /> }
					<FormPhoneInput
						isDisabled={ smsCountries.length === 0 }
						countriesList={ smsCountries }
						onChange={ ( phone: {
							phoneNumber: string;
							phoneNumberFull: string;
							countryData?: { code: string };
						} ) => {
							update( 'phoneNumber', phone.phoneNumber );
							update( 'phoneNumberFull', phone.phoneNumberFull );
							update( 'phoneCountryCode', phone.countryData?.code ?? 'US' );
						} }
						phoneInputProps={ { id: 'phone_number', placeholder: translate( 'Phone number' ) } }
						countrySelectProps={ { id: 'country_code' } }
						initialCountryCode={ data.phoneCountryCode }
						initialPhoneNumber={ data.phoneNumber }
					/>
					<div
						className={ clsx( 'a4a-form__error', { hidden: ! errors.phoneNumber } ) }
						role="alert"
					>
						{ errors.phoneNumber }
					</div>
				</div>

				<div className="a4a-signup-v3-full-row">
					<FormField label={ translate( 'Your role' ) } labelFor="userType">
						<FormSelect
							id="userType"
							value={ data.userType }
							onChange={ onFieldChange( 'userType' ) }
						>
							{ getUserTypeOptions().map( ( option ) => (
								<option key={ option.value } value={ option.value }>
									{ option.label }
								</option>
							) ) }
						</FormSelect>
					</FormField>
				</div>

				<FormFooter>
					<div className="a4a-signup-v3-details-footer">
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ handleSubmit }
							isBusy={ isBusy }
							disabled={ isBusy }
						>
							{ translate( 'Continue' ) }
						</Button>
						<p className="a4a-signup-v3-tos">
							{ translate(
								'By continuing, you agree to the {{link}}Automattic for Agencies Platform Agreement{{/link}}.',
								{
									components: {
										link: (
											<ExternalLink
												href="https://automattic.com/for-agencies/platform-agreement/"
												children={ null }
											/>
										),
									},
								}
							) }
						</p>
					</div>
				</FormFooter>
			</Form>
		</div>
	);
}
