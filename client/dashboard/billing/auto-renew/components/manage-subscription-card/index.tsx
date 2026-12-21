import { userPurchaseSetAutoRenewQuery } from '@automattic/api-queries';
import { useHasEnTranslation } from '@automattic/i18n-utils';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Notice } from '@wordpress/components';
import { DataForm } from '@wordpress/dataviews';
import { __ } from '@wordpress/i18n';
import { useState } from 'react';
import { useAuth } from '../../../../app/auth';
import { useLocale } from '../../../../app/locale';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { billingPurchaseCancelRoute } from '../../../../app-dotcom/routes/me/billing/purchases/purchase/cancel/route';
import { Card, CardBody } from '../../../../components/card';
import ConfirmModal from '../../../../components/confirm-modal';
import { isIncludedWithPlan, isOneTimePurchase } from '../../../../utils/purchase';
import { useIsSplitCancelRemoveEnabled } from '../../../hooks/use-is-split-cancel-remove-enabled';
import { form, getFields } from '../../dataviews';
import { getDisableAutoRenewWarning } from './get-disable-auto-renew-warning';
import type { Purchase } from '@automattic/api-core';

export function ManageSubscriptionCard( { purchase }: { purchase: Purchase } ) {
	const locale = useLocale();
	const hasEnTranslation = useHasEnTranslation();
	const disableAutoRenewWarning = getDisableAutoRenewWarning( purchase, locale, hasEnTranslation );
	const [ isDisableAutoRenewWarningOpen, setIsDisableAutoRenewWarningOpen ] = useState( false );
	const {
		mutate: setAutoRenew,
		error,
		isPending: isMutationPending,
		variables: pendingAutoRenew,
	} = useMutation(
		withSnackbar( userPurchaseSetAutoRenewQuery(), {
			success: ( _data, { autoRenew } ) => {
				if ( autoRenew ) {
					return __( 'Auto-renew has been enabled.' );
				}
				if (
					disableAutoRenewWarning &&
					hasEnTranslation(
						'Auto-renew has been disabled and your scheduled plan change was cancelled.'
					)
				) {
					return __( 'Auto-renew has been disabled and your scheduled plan change was cancelled.' );
				}
				return __( 'Auto-renew has been disabled.' );
			},
		} )
	);
	const { user } = useAuth();
	const navigate = useNavigate();
	const isSplitCancelRemoveEnabled = useIsSplitCancelRemoveEnabled();

	const disableAutoRenew = () => {
		if ( isSplitCancelRemoveEnabled ) {
			navigate( {
				to: billingPurchaseCancelRoute.fullPath,
				params: { purchaseId: purchase.ID },
				search: { intent: 'auto-renew' as const },
			} );
			return;
		}
		setAutoRenew( { purchaseId: purchase.ID, autoRenew: false } );
	};

	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return null;
	}

	// Auto-renew and the payment method are the partner's to manage rather than
	// the customer's, so the whole card goes for a partner-managed subscription.
	// The classic purchases page hides its equivalent block for the same reason.
	if ( purchase.is_partner_managed ) {
		return null;
	}

	if ( isIncludedWithPlan( purchase ) || isOneTimePurchase( purchase ) ) {
		return null;
	}

	// Only the toggle moves ahead of the refetch. The help text and payment method below it wait
	// for the updated purchase, so the card doesn't show a state the server hasn't confirmed yet.
	const fields = getFields( {
		isMutationPending,
		pendingAutoRenew: isMutationPending ? pendingAutoRenew?.autoRenew : undefined,
		user,
		purchase,
	} );
	if ( fields.length === 0 && ! error ) {
		return null;
	}
	return (
		<Card>
			<CardBody>
				<DataForm< Purchase >
					data={ purchase }
					fields={ fields }
					form={ form }
					onChange={ ( newData ) => {
						if ( newData.is_auto_renew_enabled === purchase.is_auto_renew_enabled ) {
							return;
						}
						if ( newData.is_auto_renew_enabled ) {
							setAutoRenew( { purchaseId: purchase.ID, autoRenew: true } );
						} else if ( disableAutoRenewWarning ) {
							setIsDisableAutoRenewWarningOpen( true );
						} else {
							disableAutoRenew();
						}
					} }
				/>

				{ disableAutoRenewWarning && (
					<ConfirmModal
						isOpen={ isDisableAutoRenewWarningOpen }
						__experimentalHideHeader={ ! hasEnTranslation( 'Turn off auto-renew?' ) }
						title={ __( 'Turn off auto-renew?' ) }
						cancelButtonText={
							hasEnTranslation( 'Keep auto-renew' ) ? __( 'Keep auto-renew' ) : undefined
						}
						confirmButtonProps={ {
							label: __( 'Turn off auto-renew' ),
							isDestructive: true,
						} }
						onCancel={ () => setIsDisableAutoRenewWarningOpen( false ) }
						onConfirm={ () => {
							setIsDisableAutoRenewWarningOpen( false );
							disableAutoRenew();
						} }
					>
						{ disableAutoRenewWarning }
					</ConfirmModal>
				) }

				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error.message }
					</Notice>
				) }
			</CardBody>
		</Card>
	);
}
