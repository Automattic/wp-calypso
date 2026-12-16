import { FormStatus, useFormStatus, usePaymentMethodId } from '@automattic/composite-checkout';
import { useTheme } from '@emotion/react';
import styled from '@emotion/styled';
import { useI18n } from '@wordpress/react-i18n';
import { Fragment, useState, useEffect, useRef } from 'react';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useCheckoutRedesignIdeas } from 'calypso/my-sites/checkout/src/components/checkout-redesign/ideas-context';
import { LeftColumn, RightColumn } from 'calypso/my-sites/checkout/src/components/ie-fallback';
import Spinner from 'calypso/my-sites/checkout/src/components/spinner';
import { logStashEvent } from 'calypso/my-sites/checkout/src/lib/analytics';
import { useContactDetails } from 'calypso/my-sites/checkout/src/lib/checkout-stores';
import AssignToAllPaymentMethods from './assign-to-all-payment-methods';
import ContactFields from './contact-fields';
import CreditCardCvvField from './credit-card-cvv-field';
import CreditCardExpiryField from './credit-card-expiry-field';
import CreditCardLoading from './credit-card-loading';
import CreditCardNumberField from './credit-card-number-field';
import { FieldRow, CreditCardFieldsWrapper, CreditCardField } from './form-layout-components';
import { useCreditCardStoreState } from './store';
import { VgsCreditCardFields } from './vgs-credit-card-fields';
import type { CardStoreType, StripeFieldChangeInput } from './types';

// In the checkout redesign, Ebanx's card fields (set inline, and inside VGS's
// frames) match the other fields: ink labels and 14px text.
const REDESIGN_VGS_STYLES = {
	label: { color: '#1e1e1e' },
	input: { fontSize: '14px', padding: '0 12px' },
};

const CreditCardFormFields = styled.div`
	position: relative;
`;

const LoadingIndicator = styled( Spinner )`
	position: absolute;
	right: 15px;
	top: 10px;

	.rtl & {
		right: auto;
		left: 15px;
	}
`;

export default function CreditCardFields( {
	store,
	shouldUseEbanx,
	shouldShowTaxFields,
	allowUseForAllSubscriptions,
	shouldHideCardholderName,
}: {
	store: CardStoreType;
	shouldUseEbanx?: boolean;
	shouldShowTaxFields?: boolean;
	allowUseForAllSubscriptions?: boolean;
	shouldHideCardholderName?: boolean;
} ) {
	const { __ } = useI18n();
	const theme = useTheme();
	const contactDetails = useContactDetails();
	const hasContactName = Boolean(
		contactDetails.firstName?.value?.trim() || contactDetails.lastName?.value?.trim()
	);
	const [ isStripeFullyLoaded, setIsStripeFullyLoaded ] = useState( false );
	const [ vgsFormError, setVgsFormError ] = useState< string | null >( null );
	const stripeLoadTimeoutRef = useRef< NodeJS.Timeout | null >( null );
	const hasLoggedStripeLoadTimeoutRef = useRef( false );

	const fields = useCreditCardStoreState( store, ( state ) => state.fields );
	const useForAllSubscriptions = useCreditCardStoreState(
		store,
		( state ) => state.useForAllSubscriptions
	);
	const formSubmitAttempted = useCreditCardStoreState(
		store,
		( state ) => state.formSubmitAttempted
	);

	const getField = ( key: string ) => fields[ key ] || {};
	const getFieldValue = ( key: string ) => getField( key ).value ?? '';
	const getErrorMessagesForField = ( key: string ) => {
		const managedValue = getField( key );
		return managedValue.errors ?? [];
	};
	const {
		setFieldValue,
		changeBrand,
		setCardDataError,
		setCardDataComplete,
		setUseForAllSubscriptions,
		setForBusinessUse,
	} = store;

	// We need the countryCode for the country specific payment fields which have
	// no country selector but require country data during validation and submit
	// as well as the code that decides which fields to display. Since Ebanx is
	// only available in BR, we will hard-code it here, but if we ever expand
	// Ebanx to other countries, this will need to be changed.
	const contactCountryCode = shouldUseEbanx ? 'BR' : '';
	useEffect( () => {
		setFieldValue( 'countryCode', contactCountryCode );
	}, [ contactCountryCode, setFieldValue ] );

	const cardholderName = getField( 'cardholderName' );
	const cardholderNameErrorMessages = getErrorMessagesForField( 'cardholderName' ) || [];
	const cardholderNameErrorMessage = cardholderNameErrorMessages.length
		? cardholderNameErrorMessages[ 0 ]
		: null;

	// Filling in the card form makes card the buyer's choice, so a wallet that
	// becomes available later does not replace it. Only while card is selected:
	// a form still folding away after another pick must not select card again.
	const [ selectedPaymentMethodId, setPaymentMethodId ] = usePaymentMethodId();
	const keepCardSelected = () => {
		if ( selectedPaymentMethodId === 'card' ) {
			setPaymentMethodId( 'card' );
		}
	};

	const handleStripeFieldChange = ( input: StripeFieldChangeInput ) => {
		keepCardSelected();
		setCardDataComplete( input.elementType, input.complete );
		if ( input.elementType === 'cardNumber' ) {
			changeBrand( input.brand );
		}

		if ( input.error && input.error.message ) {
			recordTracksEvent( 'calypso_checkout_composite_stripe_field_invalid_error', {
				error_type: 'Stripe field error',
				error_field: input.elementType,
				error_message: input.error.message,
			} );
			setCardDataError( input.elementType, input.error.message );
			return;
		}
		setCardDataError( input.elementType, null );
	};

	const shouldShowContactFields = shouldUseEbanx || shouldShowTaxFields;
	const { formStatus } = useFormStatus();
	const isDisabled = formStatus !== FormStatus.READY;

	// The redesign's text is antialiased, as the page around Stripe's fields is,
	// so their text and placeholders read at the same 400 weight as its inputs.
	const { hasCartCards: isRedesign } = useCheckoutRedesignIdeas();
	const stripeElementStyle = {
		base: {
			fontSize: '14px',
			color: theme.colors.textColor,
			fontFamily: theme.fonts.body,
			fontWeight: theme.weights.normal,
			...( isRedesign && { fontSmoothing: 'antialiased' } ),
			'::placeholder': {
				color: theme.colors.placeHolderTextColor,
				...( isRedesign && { fontWeight: theme.weights.normal } ),
			},
			':disabled': {
				color: theme.colors.textColorDisabled,
			},
		},
		invalid: {
			color: theme.colors.textColor,
		},
	};

	const isLoaded = shouldShowContactFields ? true : isStripeFullyLoaded;

	// Set up a timeout to detect if Stripe elements fail to load
	useEffect( () => {
		// Only monitor for Stripe loading if not using Ebanx
		if ( shouldUseEbanx || shouldShowContactFields ) {
			return;
		}

		// Set a 10 second timeout to detect if Stripe elements never load
		stripeLoadTimeoutRef.current = setTimeout( () => {
			if ( ! isStripeFullyLoaded && ! hasLoggedStripeLoadTimeoutRef.current ) {
				hasLoggedStripeLoadTimeoutRef.current = true;
				logStashEvent(
					'calypso_checkout_stripe_element_load_timeout',
					{
						error_type: 'stripe_element_load_timeout',
						error_message: 'Stripe CardNumber element did not fire onReady within timeout period',
						user_agent: navigator.userAgent,
						is_mobile: /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
							navigator.userAgent
						)
							? 'true'
							: 'false',
						tags: [ 'checkout', 'stripe-elements', 'stripe-timeout' ],
					},
					'error'
				).catch( () => {
					// Silently fail if logstash logging fails
				} );
			}
		}, 10000 );

		return () => {
			if ( stripeLoadTimeoutRef.current ) {
				clearTimeout( stripeLoadTimeoutRef.current );
			}
		};
	}, [ isStripeFullyLoaded, shouldUseEbanx, shouldShowContactFields ] );

	// Render VGS form for Ebanx payments
	if ( shouldUseEbanx && ! vgsFormError ) {
		return (
			<CreditCardFormFields className="vgs-credit-card-form-fields" onFocus={ keepCardSelected }>
				<CreditCardFieldsWrapper isLoaded>
					<div className="credit-card-fields-inner-wrapper">
						<CreditCardField
							id="cardholder-name"
							type="Text"
							autoComplete="cc-name"
							label={ __( 'Cardholder name', 'calypso' ) }
							description={ __( "Enter your name as it's written on the card", 'calypso' ) }
							value={ cardholderName?.value ?? '' }
							onChange={ ( value ) => setFieldValue( 'cardholderName', value ) }
							isError={ !! cardholderNameErrorMessage }
							errorMessage={ cardholderNameErrorMessage }
							disabled={ isDisabled }
						/>

						<VgsCreditCardFields
							labels={ {
								cardNumber: __( 'Card number', 'calypso' ),
								expiryDate: __( 'Expiry date', 'calypso' ),
								cvc: __( 'Security code', 'calypso' ),
							} }
							placeholders={ {
								cardNumber: __( '•••• •••• •••• ••••', 'calypso' ),
								expiryDate: __( 'MM / YY', 'calypso' ),
								cvc: __( 'CVC', 'calypso' ),
							} }
							onVgsFormError={ setVgsFormError }
							formSubmitAttempted={ formSubmitAttempted }
							styles={ isRedesign ? REDESIGN_VGS_STYLES : undefined }
						/>

						{ shouldShowContactFields && (
							<ContactFields
								store={ store }
								getFieldValue={ getFieldValue }
								setFieldValue={ setFieldValue }
								setForBusinessUse={ setForBusinessUse }
								getErrorMessagesForField={ getErrorMessagesForField }
								shouldUseEbanx={ shouldUseEbanx }
								shouldShowTaxFields={ shouldShowTaxFields }
							/>
						) }

						{ allowUseForAllSubscriptions && (
							<AssignToAllPaymentMethods
								isChecked={ useForAllSubscriptions }
								isDisabled={ isDisabled }
								onChange={ setUseForAllSubscriptions }
							/>
						) }
					</div>
				</CreditCardFieldsWrapper>
			</CreditCardFormFields>
		);
	}

	/* eslint-disable wpcalypso/jsx-classname-namespace */
	return (
		<CreditCardFormFields className="credit-card-form-fields" onFocus={ keepCardSelected }>
			{ ! isLoaded && <LoadingFields /> }

			<CreditCardFieldsWrapper isLoaded={ isLoaded }>
				<div className="credit-card-fields-inner-wrapper">
					{ /* Hidden only while the contact details give the name; otherwise asked for. */ }
					{ ( ! shouldHideCardholderName || ! hasContactName || cardholderNameErrorMessage ) && (
						<CreditCardField
							id="cardholder-name"
							type="Text"
							autoComplete="cc-name"
							label={ __( 'Cardholder name' ) }
							description={ __( "Enter your name as it's written on the card" ) }
							value={ cardholderName?.value ?? '' }
							onChange={ ( value ) => setFieldValue( 'cardholderName', value ) }
							isError={ !! cardholderNameErrorMessage }
							errorMessage={ cardholderNameErrorMessage }
							disabled={ isDisabled }
						/>
					) }

					<FieldRow>
						<CreditCardNumberField
							store={ store }
							setIsStripeFullyLoaded={ setIsStripeFullyLoaded }
							handleStripeFieldChange={ handleStripeFieldChange }
							handleStripeFieldFocus={ keepCardSelected }
							stripeElementStyle={ stripeElementStyle }
							shouldUseEbanx={ shouldUseEbanx }
							getErrorMessagesForField={ getErrorMessagesForField }
							setFieldValue={ setFieldValue }
							getFieldValue={ getFieldValue }
						/>

						<FieldRow gap="4%" columnWidths="48% 48%">
							<LeftColumn>
								<CreditCardExpiryField
									store={ store }
									handleStripeFieldChange={ handleStripeFieldChange }
									handleStripeFieldFocus={ keepCardSelected }
									stripeElementStyle={ stripeElementStyle }
									shouldUseEbanx={ shouldUseEbanx }
									getErrorMessagesForField={ getErrorMessagesForField }
									setFieldValue={ setFieldValue }
									getFieldValue={ getFieldValue }
								/>
							</LeftColumn>
							<RightColumn>
								<CreditCardCvvField
									store={ store }
									handleStripeFieldChange={ handleStripeFieldChange }
									handleStripeFieldFocus={ keepCardSelected }
									stripeElementStyle={ stripeElementStyle }
									shouldUseEbanx={ shouldUseEbanx }
									getErrorMessagesForField={ getErrorMessagesForField }
									setFieldValue={ setFieldValue }
									getFieldValue={ getFieldValue }
								/>
							</RightColumn>
						</FieldRow>
					</FieldRow>

					{ shouldShowContactFields && (
						<ContactFields
							store={ store }
							getFieldValue={ getFieldValue }
							setFieldValue={ setFieldValue }
							setForBusinessUse={ setForBusinessUse }
							getErrorMessagesForField={ getErrorMessagesForField }
							shouldUseEbanx={ shouldUseEbanx }
							shouldShowTaxFields={ shouldShowTaxFields }
						/>
					) }

					{ allowUseForAllSubscriptions && (
						<AssignToAllPaymentMethods
							isChecked={ useForAllSubscriptions }
							isDisabled={ isDisabled }
							onChange={ setUseForAllSubscriptions }
						/>
					) }
				</div>
			</CreditCardFieldsWrapper>
		</CreditCardFormFields>
	);
}

function LoadingFields() {
	return (
		<Fragment>
			<LoadingIndicator />
			<CreditCardLoading />
		</Fragment>
	);
}
