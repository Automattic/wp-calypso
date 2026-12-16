import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { CardNumberElement } from '@stripe/react-stripe-js';
import { useI18n } from '@wordpress/react-i18n';
import CreditCardNumberInput from 'calypso/components/upgrades/credit-card-number-input';
import {
	CardBrandLogos,
	CardSecureNote,
} from '../../components/checkout-redesign/card-field-extras';
import { useCheckoutRedesignIdeas } from '../../components/checkout-redesign/ideas-context';
import { Label, LabelText, StripeFieldWrapper, StripeErrorMessage } from './form-layout-components';
import { useCreditCardStoreState } from './store';
import type { CardStoreType, StripeFieldChangeInput } from './types';
import type { StripeElementStyle } from '@stripe/stripe-js';

export default function CreditCardNumberField( {
	store,
	setIsStripeFullyLoaded,
	handleStripeFieldChange,
	handleStripeFieldFocus,
	stripeElementStyle,
	shouldUseEbanx = false,
	getErrorMessagesForField,
	setFieldValue,
	getFieldValue,
}: {
	store: CardStoreType;
	setIsStripeFullyLoaded: ( isLoaded: boolean ) => void;
	handleStripeFieldChange: ( input: StripeFieldChangeInput ) => void;
	handleStripeFieldFocus: () => void;
	stripeElementStyle: StripeElementStyle;
	shouldUseEbanx?: boolean;
	getErrorMessagesForField: ( key: string ) => string[];
	setFieldValue: ( key: string, value: string ) => void;
	getFieldValue: ( key: string ) => string | undefined;
} ) {
	const { __ } = useI18n();
	const { hasRedesignCopy } = useCheckoutRedesignIdeas();
	const { formStatus } = useFormStatus();
	const isDisabled = formStatus !== FormStatus.READY;

	const cardNumberError = useCreditCardStoreState(
		store,
		( state ) => state.cardDataErrors.cardNumber
	);
	const errorMessages = getErrorMessagesForField( 'number' );
	const errorMessage = errorMessages?.length > 0 ? errorMessages[ 0 ] : null;

	if ( shouldUseEbanx ) {
		return (
			<CreditCardNumberInput
				isError={ !! errorMessage }
				errorMessage={ errorMessage }
				inputMode="numeric"
				label={ __( 'Card number' ) }
				placeholder="•••• •••• •••• ••••"
				disabled={ isDisabled }
				name="number"
				onChange={ ( event: { target: { value: string } } ) =>
					setFieldValue( 'number', event.target.value )
				}
				onBlur={ ( event: { target: { value: string } } ) =>
					setFieldValue( 'number', event.target.value )
				}
				value={ getFieldValue( 'number' ) }
				autoComplete="off"
			/>
		);
	}

	/* eslint-disable wpcalypso/jsx-classname-namespace */
	return (
		<Label>
			<LabelText>
				{ __( 'Card number' ) }
				{ hasRedesignCopy && <CardSecureNote /> }
			</LabelText>
			<StripeFieldWrapper
				className="number"
				hasError={ !! cardNumberError }
				isDisabled={ isDisabled }
			>
				<CardNumberElement
					options={ {
						style: stripeElementStyle,
						disabled: isDisabled,
						// Required for EU co-brand network-choice compliance: enables Stripe's in-Element picker for co-branded cards.
						showIcon: true,
					} }
					onReady={ () => {
						setIsStripeFullyLoaded( true );
					} }
					onChange={ ( input ) => {
						handleStripeFieldChange( input );
					} }
					onFocus={ handleStripeFieldFocus }
				/>
				{ hasRedesignCopy && <CardBrandLogos /> }

				{ cardNumberError && <StripeErrorMessage>{ cardNumberError }</StripeErrorMessage> }
			</StripeFieldWrapper>
		</Label>
	);
}
