import { useNavigate } from '@tanstack/react-router';
import { Button, ToggleControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useLocale } from '../../../app/locale';
import { billingPurchasePaymentMethodChangeRoute } from '../../../app-dotcom/routes/me/billing/purchases/purchase/payment-method/change/route';
import { ActionList } from '../../../components/action-list';
import InlineSupportLink from '../../../components/inline-support-link';
import { formatDate } from '../../../utils/datetime';
import {
	isExpiredAndInGracePeriod,
	isExpiredOrRemoved,
	isExpiredWithNoAutoRenewAttemptsLeft,
	isReceivedGiftStillPrepaid,
	isRemoved,
	isRenewingBeforeExpiration,
} from '../../../utils/purchase';
import { PurchasePaymentMethod } from '../../payment-methods/components/purchase-payment-method';
import type { Purchase, User } from '@automattic/api-core';
import type { Field } from '@wordpress/dataviews';

import './style.scss';

function isAutoRenewToggleDisabled( purchase: Purchase, user: User ): boolean {
	if ( String( user.ID ) !== String( purchase.user_id ) ) {
		return true;
	}

	return purchase.is_auto_renew_enabled
		? ! purchase.can_disable_auto_renew
		: ! purchase.can_reenable_auto_renewal;
}

export function getFields( {
	isMutationPending,
	pendingAutoRenew,
	user,
	purchase,
}: {
	isMutationPending?: boolean;
	pendingAutoRenew?: boolean;
	user: User;
	purchase: Purchase;
} ): Field< Purchase >[] {
	if ( isRemoved( purchase ) ) {
		return [];
	}

	// We need to allow auto-renew to be disabled and the payment method to be
	// changed if there might still be upcoming renewal attempts, but if the
	// subscription is past expiration and there are no remaining renewal
	// attempts we don't even want to show those options because they don't
	// have any effect.
	if ( isExpiredWithNoAutoRenewAttemptsLeft( purchase ) ) {
		return [];
	}

	return [
		{
			id: 'is_auto_renew_enabled',
			label: __( 'Enable auto-renew' ),
			Edit: ( { field, data: purchase, onChange } ) => {
				const locale = useLocale();
				const navigate = useNavigate();
				const { getValue } = field;
				const help = ( () => {
					if (
						purchase.is_auto_renew_enabled &&
						purchase.renew_date &&
						isRenewingBeforeExpiration( purchase )
					) {
						const renewDate = formatDate( new Date( purchase.renew_date ), locale, {
							dateStyle: 'long',
						} );
						const isRenewingEarly =
							Boolean( purchase.expiry_date ) &&
							! purchase.is_hundred_year_domain &&
							purchase.renew_date !== purchase.expiry_date;
						if ( ! isRenewingEarly ) {
							// translators: %(date)s is a formatted date string
							return sprintf( __( 'You will be billed on %(date)s' ), { date: renewDate } );
						}
						return createInterpolateElement(
							/* translators: <renewDate/> and <expiryDate/> are formatted dates, e.g. "January 5, 2026". inlineSupportLink is a web link. */
							__(
								'You will be billed on <renewDate/>. Your subscription is paid through <expiryDate/>, but will be renewed prior to that date. <inlineSupportLink>Learn more</inlineSupportLink>'
							),
							{
								renewDate: <span>{ renewDate }</span>,
								expiryDate: (
									<span>
										{ formatDate( new Date( purchase.expiry_date ), locale, {
											dateStyle: 'long',
										} ) }
									</span>
								),
								inlineSupportLink: <InlineSupportLink supportContext="autorenewal" />,
							}
						);
					}
					if ( ! purchase.is_auto_renew_enabled && purchase.expiry_date ) {
						const date = formatDate( new Date( purchase.expiry_date ), locale, {
							dateStyle: 'long',
						} );
						if ( isExpiredOrRemoved( purchase ) ) {
							return sprintf(
								// translators: %(date)s is a formatted expiry date
								__( 'Expired on %(date)s.' ),
								{ date }
							);
						}
						return sprintf(
							// translators: %(date)s is a formatted expiry date
							__( 'Expires on %(date)s.' ),
							{ date }
						);
					}
					return undefined;
				} )();
				if (
					! purchase.is_rechargeable &&
					! purchase.is_iap_purchase &&
					( isAutoRenewToggleDisabled( purchase, user ) || isReceivedGiftStillPrepaid( purchase ) )
				) {
					if ( String( user.ID ) !== String( purchase.user_id ) ) {
						return null;
					}
					return (
						<div className="purchase-settings__action-item-standalone">
							<ActionList.ActionItem
								title={ field.label }
								description={
									isReceivedGiftStillPrepaid( purchase )
										? __(
												'Your gift is prepaid, so you only need a payment method if you want it to renew.'
											)
										: __( 'Auto-renew needs a payment method.' )
								}
								actions={
									<Button
										variant="secondary"
										size="compact"
										onClick={ () =>
											navigate( {
												to: billingPurchasePaymentMethodChangeRoute.fullPath,
												params: { purchaseId: purchase.ID },
											} )
										}
									>
										{ __( 'Add payment method' ) }
									</Button>
								}
							/>
						</div>
					);
				}
				const showNoPaymentMethodNotice =
					purchase.is_auto_renew_enabled &&
					! purchase.is_rechargeable &&
					! purchase.is_iap_purchase;
				return (
					<Stack direction="column" gap="md">
						<ToggleControl
							__nextHasNoMarginBottom
							label={
								! purchase.is_auto_renew_enabled &&
								isExpiredAndInGracePeriod( purchase ) &&
								purchase.is_jetpack_plan_or_product
									? __( 'Re-activate subscription' )
									: field.label
							}
							checked={ pendingAutoRenew ?? getValue( { item: purchase } ) }
							disabled={ isMutationPending || isAutoRenewToggleDisabled( purchase, user ) }
							onChange={ ( value: boolean ) => onChange( { is_auto_renew_enabled: value } ) }
							help={ help }
						/>
						{ showNoPaymentMethodNotice && (
							<Stack gap="md" align="center" justify="space-between">
								<span>{ __( 'Will not auto-renew because there is no payment method' ) }</span>
								<Button
									variant="secondary"
									size="compact"
									__next40pxDefaultSize
									onClick={ () =>
										navigate( {
											to: billingPurchasePaymentMethodChangeRoute.fullPath,
											params: { purchaseId: purchase.ID },
										} )
									}
								>
									{ __( 'Add payment method' ) }
								</Button>
							</Stack>
						) }
					</Stack>
				);
			},
		},
		{
			id: 'purchase_payment_method',
			isVisible: ( item ) => item.is_auto_renew_enabled && item.is_rechargeable,
			Edit: ( { data: purchase } ) => {
				return <PurchasePaymentMethod purchase={ purchase } showUpdateButton />;
			},
		},
	];
}

export const form = {
	layout: {
		type: 'regular' as const,
	},
	fields: [
		{
			id: 'autoRenew',
			label: __( 'Manage subscription' ),
			children: [ 'is_auto_renew_enabled', 'purchase_payment_method' ],
		},
	],
};
