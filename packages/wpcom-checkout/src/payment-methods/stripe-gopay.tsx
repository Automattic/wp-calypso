import { Button, FormStatus, useFormStatus } from '@automattic/composite-checkout';
import styled from '@emotion/styled';
import { useI18n } from '@wordpress/react-i18n';
import debugFactory from 'debug';
import { useEffect, useState, Fragment, ReactNode } from 'react';
import Field from '../field';
import { PaymentMethodLogos } from '../payment-method-logos';
import { SummaryLine, SummaryDetails } from '../summary-details';
import type { PaymentMethod, ProcessPayment } from '@automattic/composite-checkout';

const debug = debugFactory( 'wpcom-checkout:stripe-gopay-payment-method' );

interface StripeGopayPaymentMethodStateShape {
	customerName: string;
}

type StateSubscriber = () => void;

class StripeGopayPaymentMethodState {
	data: StripeGopayPaymentMethodStateShape = {
		customerName: '',
	};

	subscribers: StateSubscriber[] = [];

	isTouched: boolean = false;

	change = ( value: string ): void => {
		this.data.customerName = value;
		this.isTouched = true;
		this.notifySubscribers();
	};

	subscribe = ( callback: () => void ): ( () => void ) => {
		this.subscribers.push( callback );
		return () => {
			this.subscribers = this.subscribers.filter( ( subscriber ) => subscriber !== callback );
		};
	};

	notifySubscribers = (): void => {
		this.subscribers.forEach( ( subscriber ) => subscriber() );
	};
}

export function createStripeGopayMethod( {
	submitButtonContent,
}: {
	submitButtonContent: ReactNode;
} ): PaymentMethod {
	const state = new StripeGopayPaymentMethodState();

	return {
		id: 'stripe-gopay',
		hasRequiredFields: true,
		paymentProcessorId: 'stripe-gopay',
		label: <StripeGopayLabel />,
		activeContent: <StripeGopayFields state={ state } />,
		submitButton: (
			<StripeGopayPayButton state={ state } submitButtonContent={ submitButtonContent } />
		),
		inactiveContent: <StripeGopaySummary state={ state } />,
		getAriaLabel: ( __ ) => __( 'GoPay' ),
	};
}

function useSubscribeToEventEmitter( state: StripeGopayPaymentMethodState ) {
	const [ , forceReload ] = useState( 0 );
	useEffect( () => {
		return state.subscribe( () => {
			forceReload( ( val: number ) => val + 1 );
		} );
	}, [ state ] );
}

const StripeGopayFormWrapper = styled.div`
	padding: 16px;
	position: relative;

	::after {
		display: block;
		width: calc( 100% - 6px );
		height: 1px;
		content: '';
		background: ${ ( props ) => props.theme.colors.borderColorLight };
		position: absolute;
		top: 0;
		left: 3px;

		.rtl & {
			right: 3px;
			left: auto;
		}
	}
`;

const StripeGopayField = styled( Field )`
	margin-top: 16px;

	:first-of-type {
		margin-top: 0;
	}
`;

function StripeGopayFields( { state }: { state: StripeGopayPaymentMethodState } ) {
	const { __ } = useI18n();
	useSubscribeToEventEmitter( state );
	const { formStatus } = useFormStatus();
	const isDisabled = formStatus !== FormStatus.READY;

	return (
		<StripeGopayFormWrapper>
			<StripeGopayField
				id="stripe-gopay-cardholder-name"
				type="Text"
				autoComplete="cc-name"
				label={ __( 'Your name' ) }
				value={ state.data.customerName }
				onChange={ state.change }
				isError={ state.isTouched && state.data.customerName.length === 0 }
				errorMessage={ __( 'This field is required' ) }
				disabled={ isDisabled }
			/>
		</StripeGopayFormWrapper>
	);
}

function StripeGopayPayButton( {
	disabled,
	onClick,
	state,
	submitButtonContent,
}: {
	disabled?: boolean;
	onClick?: ProcessPayment;
	state: StripeGopayPaymentMethodState;
	submitButtonContent: ReactNode;
} ) {
	const { formStatus } = useFormStatus();

	if ( ! onClick ) {
		throw new Error(
			'Missing onClick prop; StripeGopayPayButton must be used as a payment button in CheckoutSubmitButton'
		);
	}

	return (
		<Button
			disabled={ disabled }
			onClick={ () => {
				if ( isFormValid( state ) ) {
					debug( 'submitting GoPay payment' );
					onClick( {
						name: state.data.customerName,
					} );
				}
			} }
			buttonType="primary"
			isBusy={ FormStatus.SUBMITTING === formStatus }
			fullWidth
		>
			{ submitButtonContent }
		</Button>
	);
}

function isFormValid( state: StripeGopayPaymentMethodState ) {
	if ( ! state.data.customerName.length ) {
		// Touch the field so it displays a validation error
		state.change( '' );
		return false;
	}
	return true;
}

function StripeGopayLabel() {
	const { __ } = useI18n();

	return (
		<Fragment>
			<span>{ __( 'GoPay' ) }</span>
			<PaymentMethodLogos className="stripe-gopay__logo payment-logos">
				<StripeGopayIcon />
			</PaymentMethodLogos>
		</Fragment>
	);
}

export function StripeGopayIcon() {
	return (
		<svg
			width="50"
			height="20"
			viewBox="0 0 126 50"
			xmlns="http://www.w3.org/2000/svg"
			aria-hidden="true"
		>
			<rect width="126" height="50" rx="4" fill="#00AED6" />
			<text
				x="63"
				y="34"
				fontFamily="Arial, sans-serif"
				fontSize="20"
				fontWeight="bold"
				fill="#FFFFFF"
				textAnchor="middle"
			>
				GoPay
			</text>
		</svg>
	);
}

function StripeGopaySummary( { state }: { state: StripeGopayPaymentMethodState } ) {
	useSubscribeToEventEmitter( state );

	return (
		<SummaryDetails>
			<SummaryLine>{ state.data.customerName }</SummaryLine>
		</SummaryDetails>
	);
}
