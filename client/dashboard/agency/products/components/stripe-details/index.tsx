import { formatCurrency } from '@automattic/number-formatters';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Notice } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import {
	STRIPE_HOSTING_CREDITS,
	STRIPE_HOSTING_CREDITS_PER_TPV_USD,
	STRIPE_REVENUE_SHARE_BPS,
} from '../../../payment-gateways/constants';

const PROGRAM_INCENTIVES_URL = 'https://automattic.com/for-agencies/program-incentives/';

export default function StripeDetails() {
	const { recordTracksEvent } = useAnalytics();

	return (
		<>
			<Notice>{ __( 'This extension requires WooCommerce.' ) }</Notice>
			<Stack direction="column" gap="sm">
				<Text variant="heading-md">{ __( 'Revenue share terms' ) }</Text>
				<Text tone="muted">
					{ __(
						'To qualify for revenue sharing, you must install and connect the Automattic for Agencies plugin and the official Stripe extension on your client sites. We recommend using this marketplace to install Stripe after adding the Automattic for Agencies plugin for easier license and client site management.'
					) }
				</Text>
				<Text tone="muted">
					{ createInterpolateElement(
						sprintf(
							/* translators: %1$s: basis points, e.g. X; %2$s: hosting credits, e.g. $Y; %3$s: payments volume, e.g. $1,000,000 */
							__(
								'You will receive a revenue share of %1$s basis points on new Total Payments Volume (“TPV”) on client sites, plus %2$s in Pressable hosting credits for every %3$s in TPV you migrate. <a>View full terms</a>'
							),
							STRIPE_REVENUE_SHARE_BPS,
							STRIPE_HOSTING_CREDITS,
							formatCurrency( STRIPE_HOSTING_CREDITS_PER_TPV_USD, 'USD', { stripZeros: true } )
						),
						{
							a: (
								<Link
									openInNewTab
									href={ PROGRAM_INCENTIVES_URL }
									onClick={ () =>
										recordTracksEvent(
											'calypso_a4a_marketplace_products_overview_stripe_view_full_terms_click'
										)
									}
								>
									{ null }
								</Link>
							),
						}
					) }
				</Text>
				<Text tone="muted">
					{ __(
						'Stores that move from WooPayments to Stripe don’t qualify. ACH payments and Stripe Capital loans don’t count toward TPV.'
					) }
				</Text>
			</Stack>
			<Stack direction="column" gap="sm">
				<Text variant="heading-md">{ __( 'About Stripe' ) }</Text>
				<Text tone="muted">
					{ __(
						'Stripe for WooCommerce is the official extension built by Stripe and WooCommerce. Clients keep their own Stripe account and accept cards, digital wallets, buy now, pay later, and local payment methods at checkout.'
					) }
				</Text>
				<Text tone="muted">
					{ __(
						'Choose Stripe for clients who already use a Stripe account, or whose store isn’t eligible for WooPayments. For everyone else, we recommend WooPayments.'
					) }
				</Text>
			</Stack>
		</>
	);
}
