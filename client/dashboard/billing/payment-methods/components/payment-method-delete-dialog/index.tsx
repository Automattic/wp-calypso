import { userPurchasesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __experimentalConfirmDialog as ConfirmDialog } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useLocale } from '../../../../app/locale';
import { Heading } from '../../../../components/heading';
import { Notice } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { formatDate } from '../../../../utils/datetime';
import { mightStillAutoRenew } from '../../../../utils/purchase';
import { PaymentMethodDetails } from '../payment-method-details';
import type { Purchase, StoredPaymentMethod } from '@automattic/api-core';

interface PaymentMethodDeleteDialogProps {
	paymentMethod: StoredPaymentMethod;
	isVisible: boolean;
	onCancel: () => void;
	onConfirm: () => void;
}

export const PaymentMethodDeleteDialog = ( {
	paymentMethod,
	onCancel,
	isVisible,
	onConfirm,
}: PaymentMethodDeleteDialogProps ) => {
	const locale = useLocale();
	const { data: purchases } = useQuery( userPurchasesQuery() );
	const associatedSubscriptions =
		purchases?.filter(
			( purchase: Purchase ) =>
				purchase.stored_details_id === paymentMethod.stored_details_id &&
				mightStillAutoRenew( purchase )
		) ?? [];

	if ( ! isVisible ) {
		return null;
	}

	return (
		<ConfirmDialog
			isOpen={ isVisible }
			confirmButtonText={ __( 'Remove payment method' ) }
			size="large"
			onConfirm={ onConfirm }
			onCancel={ onCancel }
		>
			<Stack direction="column" gap="xl">
				<Heading level={ 2 } variant="heading-xl">
					{ __( 'Remove payment method' ) }
				</Heading>
				<Text>
					{ __(
						'The following payment method will be removed from your account and from all the associated subscriptions.'
					) }
				</Text>

				<Stack gap="sm" align="center" justify="flex-start">
					<Stack direction="column" gap="sm">
						<Text variant="heading-md">{ paymentMethod.name }</Text>
						<PaymentMethodDetails paymentMethod={ paymentMethod } />
					</Stack>
				</Stack>

				{ associatedSubscriptions.length > 0 && (
					<Stack direction="column" gap="xl">
						<Heading level={ 3 } variant="heading-xl">
							{ __( 'Associated subscriptions' ) }
						</Heading>
						<Stack
							direction="column"
							gap="xl"
							style={
								// Make the list scrollable because it could be very large.
								// FIXME: this scrolling is not very elegant
								{ maxHeight: '150px', overflow: 'scroll', display: 'block' }
							}
						>
							{ associatedSubscriptions.map( ( purchase: Purchase ) => (
								<Stack gap="sm" align="center" justify="space-between" key={ purchase.ID }>
									<Stack direction="column" gap="sm">
										<Text variant="heading-md">{ purchase.product_name }</Text>
										<Text>{ purchase.meta || purchase.domain }</Text>
									</Stack>
									<Text>
										{ purchase.renew_date
											? sprintf(
													// translators: %(date)s: a formatted renewal date
													__( 'Renews on %(date)s' ),
													{
														date: formatDate( new Date( purchase.renew_date ), locale, {
															dateStyle: 'long',
														} ),
													}
												)
											: __( 'Pending renewal' ) }
									</Text>
								</Stack>
							) ) }
						</Stack>
						<Notice variant="warning">
							<Text>
								{ 1 === associatedSubscriptions.length
									? __(
											'This subscription will no longer auto-renew until an alternative payment method is added.'
										)
									: __(
											'These subscriptions will no longer auto-renew until an alternative payment method is added.'
										) }
							</Text>
						</Notice>
					</Stack>
				) }
			</Stack>
		</ConfirmDialog>
	);
};
