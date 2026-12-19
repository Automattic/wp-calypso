import { useStripe } from '@automattic/calypso-stripe';
import {
	Button,
	FormStatus,
	useFormStatus,
	PAYMENT_METHOD_STEP_ID,
} from '@automattic/composite-checkout';
import { useElements, CardNumberElement } from '@stripe/react-stripe-js';
import { useState, useEffect } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import debugFactory from 'debug';
import i18n from 'i18n-calypso';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useCheckoutNotices } from '../../hooks/use-checkout-host';
import { useVgsFormSubmit } from '../../hooks/use-vgs-form-submit';
import { useVgsFormValidation } from '../../hooks/use-vgs-form-validation';
import { logStashEvent } from '../../lib/analytics';
import { getIncompleteFieldKeys, useCreditCardStoreState } from './store';
import type { CardElementType, CardStoreType } from './types';
import type { ProcessPayment } from '@automattic/composite-checkout';
import type { I18n } from '@wordpress/i18n';
import type { ReactNode } from 'react';

const debug = debugFactory( 'calypso:credit-card' );

// The name each card form last took from the contact details.
const namesFromContactDetails = new WeakMap< CardStoreType, string >();

export default function CreditCardPayButton( {
	disabled,
	onClick,
	store,
	shouldUseEbanx,
	submitButtonContent,
	getCardholderName,
	onIncompleteFields,
}: {
	disabled?: boolean;
	onClick?: ProcessPayment;
	store: CardStoreType;
	shouldUseEbanx?: boolean;
	submitButtonContent: ReactNode;
	getCardholderName?: () => string;
	/** Called when the card's own fields stop Pay, before anything else is checked. */
	onIncompleteFields?: () => void;
} ) {
	const { __ } = useI18n();
	const { stripeConfiguration, stripe } = useStripe();
	const submitVgsForm = useVgsFormSubmit();
	const { validateVgsForm } = useVgsFormValidation();
	const fields = useCreditCardStoreState( store, ( state ) => state.fields );
	const useForAllSubscriptions = useCreditCardStoreState(
		store,
		( state ) => state.useForAllSubscriptions
	);
	const useForBusiness = useCreditCardStoreState( store, ( state ) => state.useForBusiness );

	const cardholderName = fields.cardholderName;
	const { formStatus, setFormSubmitting, setFormReady } = useFormStatus();
	const paymentPartner = shouldUseEbanx ? 'ebanx' : 'stripe';
	const elements = useElements();
	const cardNumberElement = elements?.getElement( CardNumberElement ) ?? undefined;

	const [ displayFieldsError, setDisplayFieldsError ] = useState( '' );
	const { showNotice } = useCheckoutNotices();
	useEffect( () => {
		if ( displayFieldsError ) {
			// The invalid fields live in the payment step, which may be scrolled
			// out of view (e.g. behind a sticky submit button), making the click
			// look like a no-op. Bring the step's fields back into view instead
			// of jumping to the top of the page.
			document
				.getElementById( PAYMENT_METHOD_STEP_ID )
				?.scrollIntoView?.( { behavior: 'smooth', block: 'start' } );
			showNotice( { status: 'error', content: displayFieldsError, isUrgent: true } );
			setDisplayFieldsError( '' );
		}
	}, [ displayFieldsError, showNotice ] );
	// This must be typed as optional because it's injected by cloning the
	// element in CheckoutSubmitButton, but the uncloned element does not have
	// this prop yet.
	if ( ! onClick ) {
		throw new Error(
			'Missing onClick prop; CreditCardPayButton must be used as a payment button in CheckoutSubmitButton'
		);
	}

	return (
		<Button
			disabled={ disabled }
			onClick={ async () => {
				if ( getCardholderName ) {
					// The card takes the contact's name as it is at this Pay, unless the
					// shopper has typed a name of their own.
					const value = store.getState().fields.cardholderName?.value ?? '';
					if ( ! value || value === namesFromContactDetails.get( store ) ) {
						const contactName = getCardholderName();
						store.setFieldValue( 'cardholderName', contactName );
						namesFromContactDetails.set( store, contactName );
					}
				}
				if ( ! isCreditCardFormValid( store, paymentPartner, __, setDisplayFieldsError ) ) {
					onIncompleteFields?.();
					return;
				}

				if ( paymentPartner === 'stripe' ) {
					debug( 'submitting stripe payment' );
					if ( ! cardNumberElement ) {
						// This should never happen because they won't get
						// to this point if the credit card fields are not
						// filled-in (see isCreditCardFormValid) but it
						// seems to happen so let's tell the user
						// something.
						setDisplayFieldsError(
							__(
								'Something seems to be wrong with the credit card form. Please try again or contact support for help.'
							)
						);
						recordTracksEvent( 'calypso_checkout_card_missing_element', {
							error: 'No card number element found on page when submtting form.',
						} );
						logStashEvent( 'calypso_checkout_card_missing_element', {
							error: 'No card number element found on page when submtting form.',
						} );
						return;
					}
					onClick( {
						stripe,
						name: store.getState().fields.cardholderName?.value,
						stripeConfiguration,
						cardNumberElement,
						paymentPartner,
						countryCode: fields?.countryCode?.value ?? '',
						postalCode: fields?.postalCode?.value ?? '',
						state: fields?.state?.value,
						city: fields?.city?.value,
						organization: fields?.organization?.value,
						address: fields?.address1?.value,
						useForAllSubscriptions,
						useForBusiness,
						eventSource: 'checkout',
					} );
					return;
				}

				if ( paymentPartner === 'ebanx' ) {
					debug( 'submitting ebanx payment' );

					const billingDetails = {
						name: cardholderName?.value || '',
						countryCode: fields?.countryCode?.value || '',
						state: fields?.state?.value || '',
						city: fields?.city?.value || '',
						postalCode: fields[ 'postal-code' ]?.value || '',
						address: fields[ 'address-1' ]?.value || '',
						streetNumber: fields[ 'street-number' ]?.value || '',
						phoneNumber: fields[ 'phone-number' ]?.value || '',
						document: fields?.document?.value || '', // Taxpayer Identification Number
					};

					// VGS flow: validate form before attempting submission
					// This will trigger VGS to show validation errors for invalid fields
					const vgsValidation = validateVgsForm();
					if ( ! vgsValidation.isValid ) {
						debug( 'VGS form validation failed', vgsValidation.errorMessage );
						// Mark form submission as attempted to show field errors
						store.setFormSubmitAttempted( true );
						setDisplayFieldsError(
							vgsValidation.errorMessage || __( 'Please check your card details and try again.' )
						);
						return;
					}

					// VGS form is valid, proceed with submission
					// Set form to submitting state immediately to show loading indicator
					setFormSubmitting();
					try {
						const vgsTokens = await submitVgsForm();
						onClick( {
							...billingDetails,
							paymentPartner: 'ebanx',
							vgsTokens,
						} );
					} catch ( error ) {
						debug( 'VGS form submission failed', error );
						// Reset form status to allow user to retry
						setFormReady();
						setDisplayFieldsError(
							__( 'Failed to process card information. Please check your details and try again.' )
						);
					}
					return;
				}

				throw new Error(
					'Unrecognized payment partner in submit handler: "' + paymentPartner + '"'
				);
			} }
			buttonType="primary"
			isBusy={ FormStatus.SUBMITTING === formStatus }
			fullWidth
		>
			{ submitButtonContent }
		</Button>
	);
}

function isCreditCardFormValid(
	store: CardStoreType,
	paymentPartner: string,
	__: I18n[ '__' ],
	setDisplayFieldsError: ( value: string ) => void
) {
	debug( 'validating credit card fields for partner', paymentPartner );

	// Builds the "fill out these fields" notice, naming each missing field.
	// Falls back to a generic message when no labels are available.
	function setFieldsError( fieldLabels: string[] = [] ) {
		if ( ! fieldLabels.length ) {
			setDisplayFieldsError(
				__( 'Something seems to be missing — please fill out all the required fields.' )
			);
			return;
		}
		setDisplayFieldsError(
			sprintf(
				/* translators: %s is a comma-separated list of payment form field names, e.g. "Card number, Security code" */
				__( 'Please fill out the required fields: %s' ),
				new Intl.ListFormat( i18n.getLocaleSlug() ?? 'en', {
					style: 'long',
					type: 'conjunction',
				} ).format( fieldLabels )
			)
		);
	}

	switch ( paymentPartner ) {
		case 'stripe': {
			// Declared in form order, which is the order the notice lists them in.
			// Keep in sync with the labels rendered by credit-card-number-field,
			// credit-card-expiry-field and credit-card-cvv-field — the notice is
			// only useful if it names the fields the way the form does.
			const cardElementLabels: Record< CardElementType, string > = {
				cardNumber: __( 'Card number' ),
				cardExpiry: __( 'Expiry date' ),
				cardCvc: __( 'Security code' ),
			};
			const missingFieldLabels: string[] = [];

			const fields = store.getState().fields;
			const cardholderName = fields.cardholderName;
			if ( ! cardholderName?.value?.length ) {
				// Touch the field so it displays a validation error
				store.setFieldValue( 'cardholderName', '' );
				store.setFieldError( 'cardholderName', __( 'This field is required' ) );
				missingFieldLabels.push( __( 'Cardholder name' ) );
			}
			const errors = store.getState().cardDataErrors;
			const incompleteFieldKeys = getIncompleteFieldKeys( store.getState() );
			const areThereErrors = Object.keys( errors ).some( ( errorKey ) => errors[ errorKey ] );

			if ( incompleteFieldKeys.length > 0 ) {
				// Show "this field is required" for each incomplete field
				incompleteFieldKeys.forEach( ( key ) =>
					store.setCardDataError( key, __( 'This field is required' ) )
				);
				missingFieldLabels.push(
					...Object.entries( cardElementLabels )
						.filter( ( [ key ] ) => incompleteFieldKeys.includes( key as CardElementType ) )
						.map( ( [ , label ] ) => label )
				);
			}
			if ( areThereErrors || ! cardholderName?.value?.length || incompleteFieldKeys.length > 0 ) {
				setFieldsError( missingFieldLabels );
				debug( 'card info is not valid', { errors, incompleteFieldKeys, cardholderName } );

				return false;
			}
			return true;
		}

		case 'ebanx': {
			// Touch fields so that we show errors
			store.touchAllFields();

			const rawState = store.getState().fields;

			// Validate billing fields only here
			// VGS card fields validation is handled separately via useVgsFormValidation hook
			// which checks the VGS form state directly
			let isValid = true;
			// The required fields, in the order the form renders them, mapped to
			// the labels it renders them under. Keep in sync with
			// country-specific-payment-fields.tsx and credit-card-fields.tsx:
			// the notice is only useful if it names the fields the way the form
			// does.
			const requiredFieldLabels: Record< string, string > = {
				cardholderName: __( 'Cardholder name' ),
				document: __( 'Taxpayer Identification Number' ),
				'phone-number': __( 'Phone' ),
				'address-1': __( 'Address' ),
				'street-number': __( 'Street Number' ),
				city: __( 'City' ),
				state: __( 'State' ),
				'postal-code': __( 'Postal Code' ),
			};
			const missingFieldLabels: string[] = [];

			Object.entries( requiredFieldLabels ).forEach( ( [ fieldName, label ] ) => {
				const fieldValue = rawState[ fieldName ]?.value;
				if ( ! fieldValue || fieldValue.trim() === '' ) {
					isValid = false;
					store.setFieldError( fieldName, __( 'This field is required' ) );
					missingFieldLabels.push( label );
				}
			} );

			if ( ! isValid ) {
				setFieldsError( missingFieldLabels );
			}

			debug( 'ebanx validation - cardholder name and contact details', {
				isValid,
			} );

			return isValid;
		}

		default: {
			throw new RangeError( 'Unexpected payment partner "' + paymentPartner + '"' );
		}
	}
}
