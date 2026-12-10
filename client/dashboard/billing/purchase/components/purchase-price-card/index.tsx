import { useHasEnTranslation } from '@automattic/i18n-utils';
import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { currencyDollar } from '@wordpress/icons';
import OverviewCard from '../../../../components/overview-card';
import {
	EmailPlanPriceCard,
	isEmailPlanManagementEnabled,
} from '../../../../emails/email-plans/components/email-plan';
import {
	getBillPeriodLabel,
	getDelayedDowngradeRenewalPriceText,
	isCentennialPurchase,
	isOneTimePurchase,
	isReceivedGiftStillPrepaid,
} from '../../../../utils/purchase';
import type { Purchase } from '@automattic/api-core';

export function PurchasePriceCard( { purchase }: { purchase: Purchase } ) {
	const hasEnTranslation = useHasEnTranslation();
	const isCentennial = isCentennialPurchase( purchase );
	// Email plans are billed per mailbox; show the per-mailbox renewal price.
	if ( isEmailPlanManagementEnabled( purchase ) && ! purchase.is_trial_plan ) {
		return <EmailPlanPriceCard purchase={ purchase } />;
	}
	if ( isCentennial ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ formatCurrency( purchase.price_integer, purchase.currency_code, {
					isSmallestUnit: true,
				} ) }
			/>
		);
	}
	// There is no WordPress.com price to show for a subscription the partner bills.
	if ( purchase.is_partner_managed ) {
		return null;
	}
	if ( purchase.is_trial_plan ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ __( 'Free Trial' ) }
			/>
		);
	}
	if ( isReceivedGiftStillPrepaid( purchase ) ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ sprintf(
					// translators: %s is the name of the person who bought the plan as a gift
					__( 'Paid by %s' ),
					purchase.wpcom_gift_buyer_name
				) }
			/>
		);
	}
	if ( isOneTimePurchase( purchase ) ) {
		return (
			<OverviewCard
				icon={ currencyDollar }
				title={ __( 'Price' ) }
				heading={ formatCurrency( purchase.regular_price_integer, purchase.currency_code, {
					isSmallestUnit: true,
				} ) }
				description={ __( 'Excludes taxes.' ) }
			/>
		);
	}
	const isOffer = purchase.regular_price_integer !== purchase.price_integer;
	const offerText = isOffer
		? /* translators: %(regularPrice)s is a monetary amount that the customer will be charged after this offer ends */
			sprintf( __( 'After the offer ends, the subscription price will be %(regularPrice)s.' ), {
				regularPrice: formatCurrency( purchase.regular_price_integer, purchase.currency_code, {
					isSmallestUnit: true,
					stripZeros: true,
				} ),
			} )
		: '';
	// The offer text describes the current plan, which won't renew if a downgrade is scheduled.
	const renewalNote =
		getDelayedDowngradeRenewalPriceText( purchase, hasEnTranslation ) ?? offerText;
	return (
		<OverviewCard
			icon={ currencyDollar }
			title={ __( 'Renewal price' ) }
			heading={ formatCurrency( purchase.price_integer, purchase.currency_code, {
				isSmallestUnit: true,
			} ) }
			description={
				getBillPeriodLabel( purchase ) + ' ' + __( 'Excludes taxes.' ) + ' ' + renewalNote
			}
		/>
	);
}
