import { type DomainContactDetails, DomainContactValidationResponse } from '@automattic/api-core';
import { countryListQuery, statesListQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import {
	__experimentalVStack as VStack,
	__experimentalText as Text,
	Button,
} from '@wordpress/components';
import { debounce } from '@wordpress/compose';
import { DataForm, Field, useFormValidity, FormField } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link } from '@wordpress/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ButtonStack } from '../button-stack';
import { Card, CardBody } from '../card';
import InlineSupportLink from '../inline-support-link';
import { SectionHeader } from '../section-header';
import { getCaContactFormFields, getCaContactFormLayout, hasCaDomain } from './ca-contact-fields';
import { getContactFormFields } from './contact-form-fields';
import { mapValidationMessagesToFieldErrors } from './contact-validation-utils';
import {
	getFrContactFormFields,
	getFrContactFormLayout,
	getFrExtra,
	hasFrDomain,
	hasFrOrganizationFields,
	validateFrOrganization,
} from './fr-contact-fields';
import { isEuOrUkAddressFormat, RegionAddressFieldsLayout } from './region-address-fieldsets';
import {
	getUkContactFormFields,
	getUkContactFormLayout,
	getUkExtra,
	hasUkDomain,
} from './uk-contact-fields';
import type { UseMutateAsyncFunction } from '@tanstack/react-query';
interface ContactFormProps {
	initialData?: DomainContactDetails;
	title?: string;
	beforeFormCard?: React.ReactNode;
	beforeForm?: React.ReactNode;
	/**
	 * The domains being edited. Drives the ccTLD sections, which the registrar
	 * requires on the payload for TLDs such as `.uk`.
	 */
	domainNames: string[];
	isSubmitting: boolean;
	onSubmit: ( normalizedFormData: DomainContactDetails ) => void;
	validate: UseMutateAsyncFunction< DomainContactValidationResponse, Error, DomainContactDetails >;
}

export default function ContactForm( {
	initialData,
	title,
	domainNames,
	isSubmitting,
	beforeFormCard,
	beforeForm,
	onSubmit,
	validate,
}: ContactFormProps ) {
	const { data: countryList } = useQuery( countryListQuery() );
	const [ formData, setFormData ] = useState< DomainContactDetails >(
		initialData ?? { optOutTransferLock: false }
	);
	const [ lastValidation, setLastValidation ] = useState< {
		item: DomainContactDetails;
		result: DomainContactValidationResponse;
	} | null >( null );
	const selectedCountryCode = formData.countryCode ?? initialData?.countryCode ?? '';
	const { data: statesList } = useQuery( statesListQuery( selectedCountryCode ) );

	const normalizedFormData = useMemo( () => {
		if ( ! statesList || statesList.length === 0 ) {
			if ( formData.state && isEuOrUkAddressFormat( selectedCountryCode ) ) {
				// Clear the state field. The layout hides that field for countries that use
				// the EU or UK address format, and the registrar might reject it if sent.
				return { ...formData, state: '' };
			}
			return formData;
		}

		// A state from another country (or free text) has no entry in the list, so
		// clear it and let the user pick one rather than silently substituting.
		const isValidState = statesList.some( ( state ) => state.code === formData.state );
		if ( formData.state && ! isValidState ) {
			return { ...formData, state: '' };
		}

		return formData;
	}, [ formData, statesList, selectedCountryCode ] );

	const isDirty = ! ( JSON.stringify( normalizedFormData ) === JSON.stringify( initialData ) );

	const handleSubmit = ( e: React.FormEvent ) => {
		e.preventDefault();
		onSubmit( normalizedFormData );
	};

	const asyncValidator = useMemo( () => {
		type ValidationCallbacks = {
			resolve: ( value: DomainContactValidationResponse ) => void;
			reject: ( reason: unknown ) => void;
		};

		let pendingCallbacks: ValidationCallbacks[] = [];

		const performValidation = ( item: DomainContactDetails ) => {
			const callbacks = [ ...pendingCallbacks ];
			pendingCallbacks = [];

			validate( item )
				.then( ( result ) => {
					setLastValidation( { item, result } );
					callbacks.forEach( ( callback ) => callback.resolve( result ) );
				} )
				.catch( ( error ) => {
					callbacks.forEach( ( callback ) => callback.reject( error ) );
				} );
		};

		const debounced = debounce( performValidation as ( ...args: unknown[] ) => unknown, 800 ) as (
			item: DomainContactDetails
		) => void;

		return ( item: DomainContactDetails ) =>
			new Promise< DomainContactValidationResponse >( ( resolve, reject ) => {
				pendingCallbacks.push( { resolve, reject } );
				debounced( item );
			} );
	}, [ validate ] );

	const needsUkFields = useMemo( () => hasUkDomain( domainNames ), [ domainNames ] );
	const ukRegistrantType = getUkExtra( normalizedFormData ).registrantType;
	const needsFrFields = useMemo( () => hasFrDomain( domainNames ), [ domainNames ] );
	const frRegistrantType = getFrExtra( normalizedFormData ).registrantType;
	const needsCaFields = useMemo( () => hasCaDomain( domainNames ), [ domainNames ] );
	const isOrganizationRequired = needsFrFields && hasFrOrganizationFields( frRegistrantType );

	const fields: Field< DomainContactDetails >[] = useMemo(
		() => [
			...getContactFormFields(
				countryList ?? [],
				statesList ?? [],
				selectedCountryCode,
				asyncValidator
			),
			...( needsUkFields ? getUkContactFormFields( ukRegistrantType ) : [] ),
			...( needsFrFields ? getFrContactFormFields( frRegistrantType ) : [] ),
			...( needsCaFields ? getCaContactFormFields() : [] ),
		],
		[
			countryList,
			statesList,
			selectedCountryCode,
			asyncValidator,
			needsUkFields,
			ukRegistrantType,
			needsFrFields,
			frRegistrantType,
			needsCaFields,
		]
	);

	const form = {
		layout: { type: 'regular' as const },
		fields: [
			{
				id: 'name-row',
				layout: {
					type: 'row' as const,
					alignment: 'start' as const,
				},
				children: [ 'firstName', 'lastName' ],
			} as FormField,
			'organization',
			{
				id: 'organizationNotice',
				layout: { type: 'regular' as const, labelPosition: 'none' as const },
			} as FormField,
			'email',
			{
				id: 'emailNotice',
				layout: { type: 'regular' as const, labelPosition: 'none' as const },
			} as FormField,
			'phone',
			'countryCode',
			...RegionAddressFieldsLayout( {
				statesList,
				countryList,
				countryCode: selectedCountryCode,
			} ),
			...( needsUkFields ? getUkContactFormLayout( ukRegistrantType ) : [] ),
			...( needsFrFields ? getFrContactFormLayout( frRegistrantType ) : [] ),
			...( needsCaFields ? getCaContactFormLayout() : [] ),
			'optOutTransferLock',
		],
	};

	const { validity, isValid: isFormValid } = useFormValidity( normalizedFormData, fields, form );

	// Whether the organization is required changes with the .fr registrant type,
	// but useFormValidity only re-runs a field's validators when that field's
	// value changes, so a `required` result would outlive the registrant type
	// change that toggles it. The flag is set only on the fields DataForm renders,
	// for the label, and the cross-field rule below enforces it.
	const displayFields = useMemo(
		() =>
			isOrganizationRequired
				? fields.map( ( field ) =>
						field.id === 'organization'
							? { ...field, isValid: { ...field.isValid, required: true } }
							: field
					)
				: fields,
		[ fields, isOrganizationRequired ]
	);

	// A whole-form validation can invalidate a field (e.g. postal code) whose own
	// validator DataForm won't re-run after another field (e.g. country) changes.
	// Surface every field's error from the latest response, and gate Save on them.
	const serverFieldErrors = useMemo( () => {
		const errors = mapValidationMessagesToFieldErrors(
			lastValidation && ! lastValidation.result.success ? lastValidation.result.messages : undefined
		);
		// The endpoint's verdict on the organization depends on the .fr registrant
		// type, and changing that type doesn't request a new validation.
		if (
			errors.organization &&
			lastValidation &&
			getFrExtra( lastValidation.item ).registrantType !== frRegistrantType
		) {
			delete errors.organization;
		}
		return errors;
	}, [ lastValidation, frRegistrantType ] );

	// Cross-field rules go through the same path, not through a field's own
	// validator: useFormValidity only re-runs a field's validators when that
	// field's value changes, so an error raised against the organization would
	// outlive the registrant type change that resolves it. Derived from the data,
	// it clears as soon as either side changes.
	const crossFieldErrors = useMemo( () => {
		const frOrganizationError = needsFrFields ? validateFrOrganization( normalizedFormData ) : null;
		return frOrganizationError ? { organization: frOrganizationError } : {};
	}, [ needsFrFields, normalizedFormData ] );

	const fieldErrors = useMemo(
		() => ( { ...serverFieldErrors, ...crossFieldErrors } ),
		[ serverFieldErrors, crossFieldErrors ]
	);

	const validityWithFieldErrors = useMemo( () => {
		const errors = Object.entries( fieldErrors );
		if ( ! isDirty || errors.length === 0 ) {
			return validity;
		}
		const merged: NonNullable< typeof validity > = { ...validity };
		for ( const [ fieldId, message ] of errors ) {
			// Replace, not merge: a message-less `required` validity (empty required
			// field) would otherwise take precedence over and hide this message.
			merged[ fieldId ] = { custom: { type: 'invalid', message } };
		}
		return merged;
	}, [ validity, fieldErrors, isDirty ] );

	const canSave = isFormValid && Object.keys( fieldErrors ).length === 0;

	// DataForm hides a field's error until it's touched. Reveal flagged fields by
	// re-running native validation when the flagged set changes (keyed on the set,
	// not the messages, so it doesn't re-fire or move focus while the user types).
	const fieldsContainerRef = useRef< HTMLDivElement >( null );
	const revealedErrorKeyRef = useRef( '' );
	const fieldErrorKey = Object.keys( fieldErrors ).sort().join( ',' );
	const hasServerFieldErrors = Object.keys( serverFieldErrors ).length > 0;
	useEffect( () => {
		if ( ! isDirty || ! fieldErrorKey ) {
			revealedErrorKeyRef.current = '';
			return;
		}
		if ( revealedErrorKeyRef.current === fieldErrorKey ) {
			return;
		}
		revealedErrorKeyRef.current = fieldErrorKey;

		// Defer so DataForm has applied the custom validity to the inputs first.
		const raf = requestAnimationFrame( () => {
			const container = fieldsContainerRef.current;
			if ( ! container ) {
				return;
			}
			const controls = Array.from(
				container.querySelectorAll< HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement >(
					'input, select, textarea'
				)
			);
			// filter (not find) so checkValidity() runs on every control and reveals
			// each invalid field, then focus the first invalid one. A cross-field
			// error appears on the keystroke that causes it, so focus stays where it
			// was: the controls focus themselves when they receive `invalid`.
			const focusedBefore = container.ownerDocument.activeElement;
			const invalidControls = controls.filter( ( control ) => ! control.checkValidity() );
			if ( hasServerFieldErrors ) {
				invalidControls[ 0 ]?.focus();
			} else if ( focusedBefore instanceof HTMLElement ) {
				focusedBefore.focus();
			}
		} );
		return () => cancelAnimationFrame( raf );
	}, [ isDirty, fieldErrorKey, hasServerFieldErrors ] );

	return (
		<VStack spacing={ 10 }>
			{ beforeFormCard }

			<VStack spacing={ 4 }>
				{ title && <SectionHeader title={ title } level={ 3 } /> }
				<Card>
					<CardBody>
						<VStack spacing={ 4 }>
							{ beforeForm }
							<div ref={ fieldsContainerRef }>
								<DataForm< DomainContactDetails >
									data={ normalizedFormData }
									fields={ displayFields }
									form={ form }
									validity={ validityWithFieldErrors }
									onChange={ ( edits: Partial< DomainContactDetails > ) => {
										setFormData( ( data ) => ( { ...data, ...edits } ) );
									} }
								/>
							</div>
							<Text as="p" variant="muted">
								{ createInterpolateElement(
									__(
										'By clicking <strong>Save</strong>, you agree to the applicable <agreementlink>Domain Registration Agreement</agreementlink> and confirm that the Transferee has agreed in writing to be bound by the same agreement. You authorize the respective registrar to act as your <agentlink>Designated Agent</agentlink>.'
									),
									{
										strong: <strong />,
										agreementlink: (
											<Link
												openInNewTab
												href="https://wordpress.com/automattic-domain-name-registration-agreement/"
											>
												{ __( 'Domain Registration Agreement' ) }
											</Link>
										),
										agentlink: <InlineSupportLink supportContext="domain-designated-agent" />,
									}
								) }
							</Text>
							<form onSubmit={ handleSubmit }>
								<ButtonStack justify="flex-start">
									<Button
										__next40pxDefaultSize
										variant="primary"
										type="submit"
										isBusy={ isSubmitting }
										disabled={ ! canSave || ! isDirty || isSubmitting }
									>
										{ __( 'Save' ) }
									</Button>
								</ButtonStack>
							</form>
						</VStack>
					</CardBody>
				</Card>
			</VStack>
		</VStack>
	);
}
