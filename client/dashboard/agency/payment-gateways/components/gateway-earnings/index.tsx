import { formatCurrency } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import ConsolidatedStatCard from '../../../../components/consolidated-stat-card';
import Grid from '../../../../components/grid';
import { Text } from '../../../../components/text';
import PayoutCards from '../../../payouts/components/payout-cards';
import { STRIPE_HOSTING_CREDITS, STRIPE_HOSTING_CREDITS_PER_TPV_USD } from '../../constants';
import { getCombinedEarnings } from '../../utils/earnings';
import { PAYMENT_GATEWAYS } from '../../utils/gateways';
import type { EarningsByGateway, PaymentGatewayId } from '../../types';

/** What the agency has earned across both gateways, and what to expect next. */
export default function GatewayEarnings( {
	earnings,
	connectedGateways,
	isLoading,
	locale,
}: {
	earnings: EarningsByGateway;
	connectedGateways: PaymentGatewayId[];
	isLoading: boolean;
	locale?: string;
} ) {
	const { paid, paidByGateway, previousQuarter, currentQuarter, hostingCredits } =
		getCombinedEarnings( earnings );
	// Splits the total only between gateways it has numbers for.
	const splitGateways = connectedGateways.filter( ( id ) => earnings[ id ] );

	return (
		<Grid templateColumns="repeat(auto-fit, minmax(240px, 1fr))" gap="lg">
			<ConsolidatedStatCard
				value={ formatCurrency( paid, 'USD' ) }
				footerText={ __( 'Total commissions paid' ) }
				footerAction={
					splitGateways.length > 1 ? (
						<Text variant="body-sm" tone="muted">
							{ splitGateways
								.map( ( id ) =>
									sprintf(
										/* translators: %1$s: payment gateway, e.g. Stripe; %2$s: amount, e.g. $520.00 */
										__( '%1$s: %2$s' ),
										PAYMENT_GATEWAYS[ id ].name,
										formatCurrency( paidByGateway[ id ], 'USD' )
									)
								)
								.join( ' · ' ) }
						</Text>
					) : undefined
				}
				popoverTitle={ __( 'Total commissions paid' ) }
				popoverContent={
					<Stack direction="column" gap="md">
						<Text>
							{ __(
								'The total commissions we’ve paid you for payments your clients’ stores took with WooPayments and Stripe.'
							) }
						</Text>
					</Stack>
				}
				isLoading={ isLoading }
			/>
			<PayoutCards
				isWooPayments
				isFetching={ isLoading }
				previousQuarterExpectedCommission={ previousQuarter }
				currentQuarterExpectedCommission={ currentQuarter }
				locale={ locale }
			/>
			{ hostingCredits > 0 && (
				<ConsolidatedStatCard
					value={ formatCurrency( hostingCredits, 'USD' ) }
					footerText={ __( 'Pressable hosting credits earned' ) }
					popoverTitle={ __( 'Pressable hosting credits earned' ) }
					popoverContent={
						<Text>
							{ sprintf(
								/* translators: %1$s: hosting credits, e.g. $Y; %2$s: payments volume, e.g. $1,000,000 */
								__(
									'You earn %1$s in Pressable hosting credits for every %2$s in payments volume you migrate to the official Stripe extension.'
								),
								STRIPE_HOSTING_CREDITS,
								formatCurrency( STRIPE_HOSTING_CREDITS_PER_TPV_USD, 'USD', { stripZeros: true } )
							) }
						</Text>
					}
				/>
			) }
		</Grid>
	);
}
