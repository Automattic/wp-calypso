import { PaymentLogo } from '@automattic/wpcom-checkout';
import { useI18n } from '@wordpress/react-i18n';
import { Fragment } from 'react';
import {
	AmexLogo,
	CBLogo,
	JcbLogo,
	MastercardLogo,
	VisaLogo,
} from 'calypso/my-sites/checkout/src/components/payment-logos';
import { PaymentMethodLogos } from 'calypso/my-sites/checkout/src/components/payment-method-logos';
import {
	SummaryLine,
	SummaryDetails,
} from 'calypso/my-sites/checkout/src/components/summary-details';
import CreditCardFields from './credit-card-fields';
import CreditCardPayButton from './credit-card-pay-button';
import { useCreditCardStoreState } from './store';
import type { CardStoreType } from './types';
import type { PaymentMethod } from '@automattic/composite-checkout';
import type { ReactNode } from 'react';

export { createCreditCardPaymentMethodStore } from './store';

function CreditCardSummary( { store }: { store: CardStoreType } ) {
	const fields = useCreditCardStoreState( store, ( state ) => state.fields );
	const cardholderName = fields.cardholderName;
	const brand = useCreditCardStoreState( store, ( state ) => state.brand || '' );

	return (
		<SummaryDetails>
			<SummaryLine>{ cardholderName?.value }</SummaryLine>
			<SummaryLine>
				{ brand !== 'unknown' && '****' } <PaymentLogo brand={ brand } isSummary />
			</SummaryLine>
		</SummaryDetails>
	);
}

const CreditCardLabel: React.FC< {
	hasExistingCardMethods: boolean | undefined;
	currency: string | null;
} > = ( { hasExistingCardMethods, currency } ) => {
	const { __ } = useI18n();
	return (
		<Fragment>
			{ hasExistingCardMethods ? (
				<span>{ __( 'New credit or debit card' ) }</span>
			) : (
				<span>{ __( 'Credit or debit card' ) }</span>
			) }
			<CreditCardLogos currency={ currency } />
		</Fragment>
	);
};

function CreditCardLogos( { currency }: { currency: string | null } ) {
	return (
		<PaymentMethodLogos className="credit-card__logos">
			{ currency === 'EUR' && <CBLogo className="has-background" /> }
			{ currency === 'JPY' && <JcbLogo /> }
			<VisaLogo />
			<MastercardLogo />
			<AmexLogo />
		</PaymentMethodLogos>
	);
}

export function createCreditCardMethod( {
	currency,
	store,
	shouldUseEbanx,
	shouldShowTaxFields,
	submitButtonContent,
	allowUseForAllSubscriptions,
	hasExistingCardMethods,
	getCardholderName,
	onIncompleteFields,
}: {
	currency: string | null;
	store: CardStoreType;
	shouldUseEbanx?: boolean;
	shouldShowTaxFields?: boolean;
	submitButtonContent: ReactNode;
	allowUseForAllSubscriptions?: boolean;
	hasExistingCardMethods?: boolean | undefined;
	/**
	 * Hides the cardholder name field and fills the name from this instead.
	 */
	getCardholderName?: () => string;
	/** Called when the card's own fields stop Pay. */
	onIncompleteFields?: () => void;
} ): PaymentMethod {
	return {
		id: 'card',
		paymentProcessorId: 'card',
		label: (
			<CreditCardLabel hasExistingCardMethods={ hasExistingCardMethods } currency={ currency } />
		),
		hasRequiredFields: true,
		activeContent: (
			<CreditCardFields
				store={ store }
				shouldUseEbanx={ shouldUseEbanx }
				shouldShowTaxFields={ shouldShowTaxFields }
				allowUseForAllSubscriptions={ allowUseForAllSubscriptions }
				shouldHideCardholderName={ !! getCardholderName }
			/>
		),
		submitButton: (
			<CreditCardPayButton
				store={ store }
				shouldUseEbanx={ shouldUseEbanx }
				submitButtonContent={ submitButtonContent }
				getCardholderName={ getCardholderName }
				onIncompleteFields={ onIncompleteFields }
			/>
		),
		inactiveContent: <CreditCardSummary store={ store } />,
		getAriaLabel: ( __: ( text: string ) => string ) => __( 'Credit Card' ),
	};
}
