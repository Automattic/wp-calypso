import { PaymentPartners } from '@automattic/api-core';
import { __experimentalText as Text, __experimentalVStack as VStack } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import BillingDetailsField from '../billing-details-field';
import ReceiptTaxDetails from '../receipt-tax-details';
import UserVatDetails from '../user-vat-details';
import VatVendorDetails from '../vat-vendor-details';
import type { Receipt } from '@automattic/api-core';

import './style.scss';

export default function ReceiptDetails( { receipt }: { receipt: Receipt } ) {
	const paymentMethodText = getPaymentMethodText( receipt );

	return (
		<VStack spacing={ 3 } alignment="flex-start">
			<VStack spacing={ 1 } alignment="flex-start">
				<Text upperCase variant="muted" size={ 11 }>
					{ __( 'Receipt ID' ) }
				</Text>
				<span className="receipt-monospace">{ receipt.id }</span>
			</VStack>

			{ receipt.pay_ref && (
				<VStack spacing={ 1 } alignment="flex-start">
					<Text upperCase variant="muted" size={ 11 }>
						{ __( 'Transaction ID' ) }
					</Text>
					<span className="receipt-monospace">{ receipt.pay_ref }</span>
				</VStack>
			) }

			{ paymentMethodText && (
				<VStack spacing={ 1 } alignment="flex-start">
					<Text upperCase variant="muted" size={ 11 }>
						{ __( 'Payment Method' ) }
					</Text>
					<span>{ paymentMethodText }</span>
				</VStack>
			) }

			<BillingDetailsField receipt={ receipt } />

			<ReceiptTaxDetails receipt={ receipt } />
			<UserVatDetails receipt={ receipt } />
			<VatVendorDetails receipt={ receipt } />
		</VStack>
	);
}

function getPaymentMethodText( receipt: Receipt ): string | null {
	if (
		receipt.pay_part === PaymentPartners.PAYPAL_EXPRESS ||
		receipt.pay_part === PaymentPartners.PAYPAL_PPCP
	) {
		return __( 'PayPal' );
	}

	if ( receipt.cc_num !== 'XXXX' ) {
		const cardType =
			receipt.cc_display_brand?.replace( '_', ' ' ).toUpperCase() ?? receipt.cc_type.toUpperCase();
		/* translators: 1: card type (e.g., "VISA"), 2: last 4 digits of card */
		return sprintf( __( '%1$s ending in %2$s' ), cardType, receipt.cc_num );
	}

	return null;
}
