import { FormStatus, useFormStatus } from '@automattic/composite-checkout';
import { CardNumberElement, useElements } from '@stripe/react-stripe-js';
import { Button } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { Stack } from '@wordpress/ui';
import { Fragment, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { CheckboxWithSupportLink } from '../../../../components/checkbox-with-support-link';
import { Text } from '../../../../components/text';
import { CreditCardFields } from '../credit-card-fields';
import { PaymentMethodImage } from '../payment-method-image';
import {
	TaxLocationForm,
	defaultTaxLocation,
	isBusinessUseTaxLocation,
} from '../tax-location-form';
import type { StoredPaymentMethodTaxLocation } from '@automattic/api-core';
import type { PaymentMethod, ProcessPayment } from '@automattic/composite-checkout';
import type { StripeCardNumberElement } from '@stripe/stripe-js';

import './style.scss';

export interface CreditCardFormData {
	cardholderName: string;
	taxLocation: StoredPaymentMethodTaxLocation;
	useForAllSubscriptions: boolean;
}

function getDefaultFormData( {
	defaultToUseForAllSubscriptions,
}: {
	defaultToUseForAllSubscriptions?: boolean;
} ): CreditCardFormData {
	const defaultFormData: Omit< CreditCardFormData, 'useForAllSubscriptions' > = {
		cardholderName: '',
		taxLocation: defaultTaxLocation,
	};

	return {
		...defaultFormData,
		useForAllSubscriptions: defaultToUseForAllSubscriptions ?? false,
	};
}

export function createCreditCardMethod( {
	currency,
	hasExistingCardMethods,
	allowUseForAllSubscriptions,
	defaultToUseForAllSubscriptions,
}: {
	currency?: string | null | undefined;
	hasExistingCardMethods?: boolean;
	allowUseForAllSubscriptions?: boolean;
	defaultToUseForAllSubscriptions?: boolean;
} ): PaymentMethod {
	let sharedFormData = getDefaultFormData( { defaultToUseForAllSubscriptions } );
	let sharedCardNumberElement: StripeCardNumberElement | undefined;

	const CreditCardFieldsWithData = () => (
		<CreditCardFieldsWrapper
			allowUseForAllSubscriptions={ allowUseForAllSubscriptions }
			onDataChange={ ( data ) => ( sharedFormData = data ) }
			onCardElementReady={ ( element ) => ( sharedCardNumberElement = element ) }
			defaultToUseForAllSubscriptions={ defaultToUseForAllSubscriptions }
		/>
	);

	const CreditCardSubmitButtonWithData = ( props: {
		disabled?: boolean;
		onClick?: ProcessPayment;
	} ) => (
		<CreditCardSubmitButton
			{ ...props }
			getFormData={ () => sharedFormData }
			getCardElement={ () => sharedCardNumberElement }
		/>
	);

	return {
		id: 'card',
		paymentProcessorId: 'card',
		label: (
			<CreditCardLabel hasExistingCardMethods={ hasExistingCardMethods } currency={ currency } />
		),
		hasRequiredFields: true,
		activeContent: <CreditCardFieldsWithData />,
		submitButton: <CreditCardSubmitButtonWithData />,
		inactiveContent: <CreditCardSummary />,
		getAriaLabel: () => 'Credit Card',
	};
}

function CreditCardLabel( {
	hasExistingCardMethods,
	currency,
}: {
	hasExistingCardMethods?: boolean;
	currency: string | null | undefined;
} ) {
	return (
		<Fragment>
			<Stack gap="sm" align="center" justify="space-between">
				<Text>
					{ hasExistingCardMethods
						? __( 'New credit or debit card' )
						: __( 'Credit or debit card' ) }
				</Text>
			</Stack>
			<CreditCardLogos currency={ currency } />
		</Fragment>
	);
}

function CreditCardLogos( { currency }: { currency: string | null | undefined } ) {
	const logos = [];
	if ( currency === 'EUR' ) {
		logos.push( 'cb' );
	}
	if ( currency === 'JPY' ) {
		logos.push( 'jcb' );
	}
	logos.push( 'visa', 'mastercard', 'amex' );

	return (
		<Stack gap="xs" align="center" justify="flex-end" className="credit-card-logos">
			{ logos.map( ( logo ) => (
				<PaymentMethodImage key={ logo } paymentMethodType={ logo } />
			) ) }
		</Stack>
	);
}

function CreditCardFieldsWrapper( {
	allowUseForAllSubscriptions,
	onDataChange,
	onCardElementReady,
	defaultToUseForAllSubscriptions,
}: {
	allowUseForAllSubscriptions?: boolean;
	onDataChange: ( data: CreditCardFormData ) => void;
	onCardElementReady: ( element: StripeCardNumberElement | undefined ) => void;
	defaultToUseForAllSubscriptions?: boolean;
} ) {
	const [ formData, setFormData ] = useState< CreditCardFormData >(
		getDefaultFormData( { defaultToUseForAllSubscriptions } )
	);
	const elements = useElements();

	// Notify parent of card element when available
	const cardElement = elements?.getElement( CardNumberElement ) ?? undefined;
	if ( cardElement ) {
		onCardElementReady( cardElement );
	}

	const handleFieldChange = ( updates: Partial< CreditCardFormData > ) => {
		const newData = { ...formData, ...updates };
		setFormData( newData );
		onDataChange( newData );
	};

	return (
		<Stack direction="column" gap="sm" className="credit-card-fields">
			<CreditCardFields
				cardholderName={ formData.cardholderName }
				onCardholderNameChange={ ( name ) => handleFieldChange( { cardholderName: name } ) }
			/>
			<TaxLocationForm
				data={ formData.taxLocation }
				allowIsForBusinessCheckbox
				onChange={ ( updated ) =>
					handleFieldChange( { taxLocation: { ...formData.taxLocation, ...updated } } )
				}
			/>
			{ allowUseForAllSubscriptions && (
				<CheckboxWithSupportLink
					label={ __(
						'Use this payment method for all subscriptions on my account. <link>Learn more.</link>'
					) }
					supportContext="payment_method_all_subscriptions"
					checked={ formData.useForAllSubscriptions }
					onChange={ ( useForAllSubscriptions ) => handleFieldChange( { useForAllSubscriptions } ) }
				/>
			) }
		</Stack>
	);
}

function CreditCardSubmitButton( {
	disabled,
	onClick,
	getFormData,
	getCardElement,
}: {
	disabled?: boolean;
	onClick?: ProcessPayment;
	getFormData: () => CreditCardFormData;
	getCardElement: () => StripeCardNumberElement | undefined;
} ) {
	const { formStatus } = useFormStatus();
	const { createErrorNotice } = useDispatch( noticesStore );
	const { recordTracksEvent } = useAnalytics();

	const handleButtonPress = () => {
		if ( ! onClick ) {
			throw new Error(
				'Missing onClick prop; CreditCardSubmitButton must be used as a payment button in CheckoutSubmitButton'
			);
		}
		const formData = getFormData();
		const cardElement = getCardElement();

		recordTracksEvent( 'calypso_dashboard_payment_method_save_card_click' );

		if ( ! formData.taxLocation.country_code ) {
			createErrorNotice( __( 'Please select a country.' ), { type: 'snackbar' } );
			return;
		}

		onClick( {
			name: formData.cardholderName,
			countryCode: formData.taxLocation.country_code,
			postalCode: formData.taxLocation.postal_code,
			state: formData.taxLocation.subdivision_code,
			city: formData.taxLocation.city,
			organization: formData.taxLocation.organization,
			address: formData.taxLocation.address,
			useForAllSubscriptions: formData.useForAllSubscriptions,
			useForBusiness: isBusinessUseTaxLocation( formData.taxLocation )
				? Boolean( formData.taxLocation.is_for_business )
				: undefined,
			cardElement,
		} );
	};

	return (
		<Button
			disabled={ disabled }
			onClick={ handleButtonPress }
			variant="primary"
			isBusy={ FormStatus.SUBMITTING === formStatus }
		>
			{ __( 'Save card' ) }
		</Button>
	);
}

function CreditCardSummary() {
	return <>{ __( 'Credit or debit card' ) }</>;
}
