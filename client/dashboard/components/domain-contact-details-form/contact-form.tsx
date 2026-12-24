import {
	type DomainContactDetails,
	type DomainLegalAgreement,
	DomainContactValidationResponse,
} from '@automattic/api-core';
import { countryListQuery, statesListQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { debounce } from '@wordpress/compose';
import { DataForm, Field, useFormValidity, FormField, FormValidity } from '@wordpress/dataviews';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ButtonStack } from '../button-stack';
import { Card, CardBody } from '../card';
import InlineSupportLink from '../inline-support-link';
import { SectionHeader } from '../section-header';
import { Text } from '../text';
import { getCaContactFormFields, getCaContactFormLayout, hasCaDomain } from './ca-contact-fields';
import { getContactFormFields } from './contact-form-fields';
import { mapValidationMessagesToFieldErrors } from './contact-validation-utils';
import {
	getFrContactFormFields,
	getFrContactFormLayout,
	getFrExtra,
	hasFrDomain,
	isFrDomain,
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

function getParentFormFieldId(
	formFields: Array< FormField | string >,
	fieldId: string
): string | undefined {
	for ( const formField of formFields ) {
		if (
			typeof formField !== 'string' &&
			formField.children?.some(
				( child ) => ( typeof child === 'string' ? child : child.id ) === fieldId
			)
		) {
			return formField.id;
		}
	}
	return undefined;
}

function withFieldErrors(
	validity: FormValidity,
	fieldErrors: Record< string, string >,
	formFields: Array< FormField | string >,
	isDirty: boolean
): FormValidity {
	const errors = Object.entries( fieldErrors );
	if ( ! isDirty || errors.length === 0 ) {
		return validity;
	}
	const merged: NonNullable< FormValidity > = { ...validity };
	for ( const [ fieldId, message ] of errors ) {
		// Replace, not merge: a message-less `required` validity (empty required
		// field) would otherwise take precedence over and hide this message.
		const fieldValidity = { custom: { type: 'invalid' as const, message } };
		const parentId = getParentFormFieldId( formFields, fieldId );
		if ( ! parentId ) {
			merged[ fieldId ] = fieldValidity;
			continue;
		}
		// DataForm reads the validity of a combined field's child from the
		// combined field's `children`, never from the top level.
		merged[ parentId ] = {
			...merged[ parentId ],
			children: { ...merged[ parentId ]?.children, [ fieldId ]: fieldValidity },
		};
	}
	return merged;
}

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
	agreements: DomainLegalAgreement[];
	isSubmitting: boolean;
	onSubmit: ( normalizedFormData: DomainContactDetails ) => void;
	validate: UseMutateAsyncFunction< DomainContactValidationResponse, Error, DomainContactDetails >;
}

export default function ContactForm( {
	initialData,
	title,
	domainNames,
	agreements,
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

	const { asyncValidator, cancelValidation } = useMemo( () => {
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

		const debounced = debounce( performValidation as ( ...args: unknown[] ) => unknown, 800 ) as ( (
			item: DomainContactDetails
		) => void ) & { cancel: () => void };

		return {
			asyncValidator: ( item: DomainContactDetails ) =>
				new Promise< DomainContactValidationResponse >( ( resolve, reject ) => {
					pendingCallbacks.push( { resolve, reject } );
					debounced( item );
				} ),
			cancelValidation: () => debounced.cancel(),
		};
	}, [ validate ] );

	useEffect( () => cancelValidation, [ cancelValidation ] );

	const needsUkFields = useMemo( () => hasUkDomain( domainNames ), [ domainNames ] );
	const ukRegistrantType = getUkExtra( normalizedFormData ).registrantType;
	const needsFrFields = useMemo( () => hasFrDomain( domainNames ), [ domainNames ] );
	const hasOnlyFrDomains = useMemo(
		() => domainNames.length > 0 && domainNames.every( isFrDomain ),
		[ domainNames ]
	);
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
	const endpointFieldErrors = useMemo(
		() =>
			mapValidationMessagesToFieldErrors(
				lastValidation && ! lastValidation.result.success
					? lastValidation.result.messages
					: undefined
			),
		[ lastValidation ]
	);
	const serverFieldErrors = useMemo( () => {
		const errors = { ...endpointFieldErrors };
		// When every domain is .fr, keep the endpoint's verdict on the organization
		// only while it still applies. Nothing requests a new validation when the
		// name is cleared or the .fr registrant type changes, so a rejection of
		// another name would stay, and so would the endpoint's own missing-name
		// error for a .fr company or organization, which the cross-field rule below
		// derives from the current data. Other TLDs reject a missing name too and
		// have no such rule here, so with any of them the endpoint's error stays
		// until the endpoint is asked again (see the effect below).
		if ( hasOnlyFrDomains && errors.organization && lastValidation ) {
			const validated = lastValidation.item;
			const isForAnotherName =
				( validated.organization ?? '' ) !== ( normalizedFormData.organization ?? '' );
			const isFrMissingName =
				! validated.organization &&
				hasFrOrganizationFields( getFrExtra( validated ).registrantType );
			if ( isForAnotherName || isFrMissingName ) {
				delete errors.organization;
			}
		}
		return errors;
	}, [ endpointFieldErrors, lastValidation, hasOnlyFrDomains, normalizedFormData.organization ] );

	// With another TLD, the endpoint's organization error may come from that
	// TLD's rule or from the .fr one, and its message doesn't say which. Changing
	// the .fr registrant type doesn't run the organization's validators, so ask
	// the endpoint again rather than keep a verdict on a registrant type the form
	// no longer has.
	const validatedFrRegistrantType = lastValidation
		? getFrExtra( lastValidation.item ).registrantType
		: undefined;
	const shouldRevalidateOrganization =
		needsFrFields &&
		! hasOnlyFrDomains &&
		!! endpointFieldErrors.organization &&
		validatedFrRegistrantType !== frRegistrantType;
	useEffect( () => {
		if ( shouldRevalidateOrganization ) {
			// The response lands in lastValidation; a failed request keeps the error.
			asyncValidator( normalizedFormData ).catch( () => {} );
		}
	}, [ shouldRevalidateOrganization, asyncValidator, normalizedFormData ] );

	// Cross-field rules go through the same path, not through a field's own
	// validator: useFormValidity only re-runs a field's validators when that
	// field's value changes, so an error raised against the organization would
	// outlive the registrant type change that resolves it. Derived from the data,
	// it clears as soon as either side changes.
	const crossFieldErrors = useMemo( () => {
		const errors: Record< string, string > = {};
		const frOrganizationError = needsFrFields ? validateFrOrganization( normalizedFormData ) : null;
		if ( frOrganizationError ) {
			errors.organization = frOrganizationError;
		}
		if ( statesList && statesList.length > 0 && ! normalizedFormData.state ) {
			errors.state = __( 'This field is required.' );
		}
		return errors;
	}, [ needsFrFields, normalizedFormData, statesList ] );

	const fieldErrors = useMemo(
		() => ( { ...serverFieldErrors, ...crossFieldErrors } ),
		[ serverFieldErrors, crossFieldErrors ]
	);

	// Not memoized: `form` is rebuilt on every render, so a memo keyed on its
	// fields would never hit.
	const validityWithFieldErrors = withFieldErrors( validity, fieldErrors, form.fields, isDirty );

	const canSave = isFormValid && Object.keys( fieldErrors ).length === 0;

	// DataForm hides a field's error until it's touched. Reveal flagged fields by
	// re-running native validation when the flagged set changes (keyed on the set,
	// not the messages, so it doesn't re-fire or move focus while the user types).
	const fieldsContainerRef = useRef< HTMLDivElement >( null );
	const revealedErrorKeyRef = useRef( '' );
	const fieldErrorKey = Object.keys( fieldErrors ).sort().join( ',' );
	// Every field the endpoint flagged, including one the form hides for now
	// (e.g. a rejection of an organization name the user has since edited), so
	// the endpoint rejecting that field again doesn't count as new and move focus
	// away from it while the user types.
	const revealedServerErrorKeyRef = useRef( '' );
	const serverFieldErrorKey = Object.keys( serverFieldErrors ).sort().join( ',' );
	const endpointFieldErrorKey = Object.keys( endpointFieldErrors ).sort().join( ',' );
	useEffect( () => {
		if ( ! isDirty || ! fieldErrorKey ) {
			revealedErrorKeyRef.current = '';
			revealedServerErrorKeyRef.current = isDirty ? endpointFieldErrorKey : '';
			return;
		}
		if ( revealedErrorKeyRef.current === fieldErrorKey ) {
			revealedServerErrorKeyRef.current = endpointFieldErrorKey;
			return;
		}
		const revealedServerFieldIds = revealedServerErrorKeyRef.current.split( ',' );
		const hasNewServerFieldError = serverFieldErrorKey
			.split( ',' )
			.some( ( fieldId ) => fieldId && ! revealedServerFieldIds.includes( fieldId ) );

		// Defer so DataForm has applied the custom validity to the inputs first.
		// Record the keys only once the reveal runs, so a cancelled frame is retried.
		const raf = requestAnimationFrame( () => {
			revealedErrorKeyRef.current = fieldErrorKey;
			revealedServerErrorKeyRef.current = endpointFieldErrorKey;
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
			// each invalid field, then focus the first invalid one when the endpoint
			// reported a field it hadn't before. Otherwise the change is a cross-field
			// error, which appears on the keystroke that causes it, so focus stays
			// where it was: the controls focus themselves when they receive `invalid`.
			const focusedBefore = container.ownerDocument.activeElement;
			const invalidControls = controls.filter( ( control ) => ! control.checkValidity() );
			if ( hasNewServerFieldError ) {
				invalidControls[ 0 ]?.focus();
			} else if ( focusedBefore instanceof HTMLElement ) {
				focusedBefore.focus();
			}
		} );
		return () => cancelAnimationFrame( raf );
	}, [ isDirty, fieldErrorKey, serverFieldErrorKey, endpointFieldErrorKey ] );

	return (
		<Stack direction="column" gap="3xl">
			{ beforeFormCard }

			<Stack direction="column" gap="lg">
				{ title && <SectionHeader title={ title } level={ 3 } /> }
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg">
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
							{ agreements.length === 1 ? (
								<Text tone="muted" render={ <p /> }>
									{ createInterpolateElement(
										__(
											'By clicking <strong>Save</strong>, you agree to the applicable <agreementlink/> and confirm that the Transferee has agreed in writing to be bound by the same agreement. You authorize the respective registrar to act as your <agentlink>Designated Agent</agentlink>.'
										),
										{
											strong: <strong />,
											agreementlink: (
												<Link openInNewTab href={ agreements[ 0 ].url }>
													{ agreements[ 0 ].title }
												</Link>
											),
											agentlink: <InlineSupportLink supportContext="domain-designated-agent" />,
										}
									) }
								</Text>
							) : (
								<Stack direction="column" gap="sm">
									<Text tone="muted" render={ <p /> }>
										{ createInterpolateElement(
											__(
												'By clicking <strong>Save</strong>, you agree to the agreements listed below and confirm that the Transferee has agreed in writing to be bound by the same agreements. You authorize the respective registrar to act as your <agentlink>Designated Agent</agentlink>.'
											),
											{
												strong: <strong />,
												agentlink: <InlineSupportLink supportContext="domain-designated-agent" />,
											}
										) }
									</Text>
									<ul style={ { margin: 0 } }>
										{ agreements.map( ( agreement ) => (
											<li key={ agreement.url }>
												<Link openInNewTab href={ agreement.url }>
													{ agreement.title }
												</Link>
											</li>
										) ) }
									</ul>
								</Stack>
							) }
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
						</Stack>
					</CardBody>
				</Card>
			</Stack>
		</Stack>
	);
}
