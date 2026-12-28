import { sendReceiptEmailMutation, userTaxDetailsQuery } from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Button, __experimentalVStack as VStack } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingTaxDetailsRoute } from '../../../../app-dotcom/routes/me/billing/tax-details/route';
import RouterLink from '../../../../components/router-link';
import { Text } from '../../../../components/text';
import type { Receipt, TaxCustomerInfo } from '@automattic/api-core';

import './style.scss';

/**
 * The tax identity to print on a receipt.
 *
 * A receipt describes a supply that already happened, so it has to name the
 * party it happened with. The API says who that was, taking account of any
 * reissue that has since superseded the receipt. The user's current details are
 * only a stand-in for receipts served by an API that predates the field, where
 * they remain the best guess available.
 */
function useReceiptVatDetails( receipt: Receipt ): TaxCustomerInfo {
	const { data: userTaxDetails } = useSuspenseQuery( userTaxDetailsQuery() );

	return (
		receipt.tax_customer_info ?? {
			country: userTaxDetails.country ?? '',
			id: userTaxDetails.id ?? null,
			name: userTaxDetails.name ?? null,
			address: userTaxDetails.address ?? null,
		}
	);
}

export default function UserVatDetails( { receipt }: { receipt: Receipt } ) {
	const vatDetails = useReceiptVatDetails( receipt );
	const sendEmailMutation = useMutation(
		withSnackbar( sendReceiptEmailMutation(), {
			success: __( 'Your receipt was sent by email successfully.' ),
			error: __(
				'There was a problem sending your receipt. Please try again later or contact support.'
			),
		} )
	);

	const handleEmailReceipt = ( event: React.MouseEvent< HTMLButtonElement > ) => {
		event.preventDefault();
		sendEmailMutation.mutate( String( receipt.id ) );
	};

	if ( ! vatDetails.id ) {
		return null;
	}

	return (
		<Stack direction="column" gap="xs" align="flex-start">
			<Text variant="heading-sm" tone="muted">
				{ __( 'VAT Details' ) }
			</Text>
			<VStack spacing={ 0.5 } alignment="flex-start">
				<div>{ vatDetails.name }</div>
				<div>{ vatDetails.address }</div>
				<div>
					{ sprintf(
						/* translators: 1: VAT country code, 2: VAT ID number */
						__( 'VAT #: %1$s %2$s' ),
						vatDetails.country ?? '',
						vatDetails.id
					) }
				</div>
				<Text variant="body-sm" tone="muted" className="receipt-vat-details-description">
					{ createInterpolateElement(
						__(
							'You can edit your VAT details <vatDetailsLink>on this page</vatDetailsLink>. This is not an official VAT receipt. For an official VAT receipt, <emailReceiptButton>email yourself a copy</emailReceiptButton>.'
						),
						{
							vatDetailsLink: <RouterLink to={ billingTaxDetailsRoute.fullPath } />,
							emailReceiptButton: (
								<Button
									className="receipt-email-button"
									variant="link"
									onClick={ handleEmailReceipt }
									disabled={ sendEmailMutation.isPending }
								/>
							),
						}
					) }
				</Text>
			</VStack>
		</Stack>
	);
}
