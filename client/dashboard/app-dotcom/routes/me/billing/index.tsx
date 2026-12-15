import { Icon } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { backup, payment, receipt, institution, currencyDollar } from '@wordpress/icons';
import { useAppContext } from '../../../../app/context';
import { PerformanceTrackerStop } from '../../../../app/performance-tracking';
import { getMonetizeSubscriptionsPageTitle } from '../../../../billing/memberships/utils';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import RouterLinkSummaryButton from '../../../../components/router-link-summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { billingHistoryRoute } from './history/route';
import { billingMonetizeSubscriptionsRoute } from './monetize-subscriptions/route';
import { billingPaymentMethodsRoute } from './payment-methods/route';
import { billingPurchasesRoute } from './purchases/route';
import { billingTaxDetailsRoute } from './tax-details/route';

export default function BillingScreen() {
	const { supports } = useAppContext();
	const supportsBilling = supports.me && supports.me.billing;

	if ( ! supportsBilling ) {
		return null;
	}

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Billing' ) }
					description={ __( 'View your billing information and payment methods.' ) }
				/>
			}
		>
			<SummaryButtonList>
				<RouterLinkSummaryButton
					title={ __( 'Active upgrades' ) }
					description={ __(
						'View your current plan and usage as well as other active purchases.'
					) }
					decoration={ <Icon icon={ receipt } /> }
					to={ billingPurchasesRoute.to }
				/>
				{ supportsBilling.monetizeSubscriptions ? (
					<RouterLinkSummaryButton
						title={ getMonetizeSubscriptionsPageTitle() }
						description={ __( 'Manage memberships and donations from other WordPress.com sites.' ) }
						decoration={ <Icon icon={ currencyDollar } /> }
						to={ billingMonetizeSubscriptionsRoute.to }
					/>
				) : null }
				<RouterLinkSummaryButton
					title={ __( 'Billing history' ) }
					description={ __( 'View email receipts for past purchases.' ) }
					decoration={ <Icon icon={ backup } /> }
					to={ billingHistoryRoute.to }
				/>
				<RouterLinkSummaryButton
					title={ __( 'Payment methods' ) }
					description={ __( 'Manage credit cards saved to your account.' ) }
					decoration={ <Icon icon={ payment } /> }
					to={ billingPaymentMethodsRoute.to }
				/>
				<RouterLinkSummaryButton
					title={ __( 'Tax details' ) }
					description={ __( 'Configure tax details (VAT/GST/CT) to be included on all receipts.' ) }
					decoration={ <Icon icon={ institution } /> }
					to={ billingTaxDetailsRoute.to }
				/>
			</SummaryButtonList>
			<PerformanceTrackerStop />
		</PageLayout>
	);
}
