import { formatCurrency } from '@automattic/number-formatters';
import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import ConsolidatedStatCard from '../../../../components/consolidated-stat-card';
import Grid from '../../../../components/grid';
import InlineSupportLink from '../../../../components/inline-support-link';
import { Text } from '../../../../components/text';
import PayoutCards from '../../../payouts/components/payout-cards';
import useConsolidatedPayoutData from '../../../payouts/hooks/use-consolidated-payout-data';
import { downloadCommissionsCsv } from '../../utils/download-commissions-csv';
import type { AgencyProduct, Referral, ReferralCommissionPayout } from '@automattic/api-core';

const AGENCY_EARNINGS_LEARN_MORE_LINK =
	'https://agencieshelp.automattic.com/knowledge-base/automattic-for-agencies-earnings/';

function findClientTotalCommission(
	referral: Referral,
	referralCommissionPayout?: ReferralCommissionPayout
): number | undefined {
	if ( ! referralCommissionPayout?.client_data?.length ) {
		return undefined;
	}
	const client = referralCommissionPayout.client_data.find(
		( c ) =>
			c.client_user_id === referral.client.id ||
			c.email?.toLowerCase() === referral.client.email?.toLowerCase()
	);
	return client?.total_commission;
}

interface ConsolidatedViewsProps {
	referrals: Referral[];
	referralCommissionPayout?: ReferralCommissionPayout;
	isSingleClient?: boolean;
	isLoading?: boolean;
	isLoadingCommissionPayout?: boolean;
	/** Each app passes its own user locale for date formatting. */
	locale?: string;
	/** Product catalog for resolving commission rates in the CSV export. */
	products?: AgencyProduct[];
	/** Each app passes its own analytics client. */
	recordTracksEvent?: ( eventName: string, properties?: Record< string, unknown > ) => void;
}

export default function ConsolidatedViews( {
	referrals,
	referralCommissionPayout,
	isSingleClient,
	isLoading,
	isLoadingCommissionPayout,
	locale,
	products,
	recordTracksEvent,
}: ConsolidatedViewsProps ) {
	const { previousQuarterExpectedCommission, currentQuarterExpectedCommission, pendingOrders } =
		useConsolidatedPayoutData( referrals );

	const totalPayouts = isSingleClient
		? findClientTotalCommission( referrals[ 0 ], referralCommissionPayout )
		: referralCommissionPayout?.total_commission;

	const handleDownloadCsv = () => {
		recordTracksEvent?.( 'calypso_a4a_referrals_download_commissions_csv', {
			detailed_view: isSingleClient,
		} );
		downloadCommissionsCsv( {
			referrals,
			products: products ?? [],
			referralCommissionPayout,
			isSingleClient,
			clientEmail: isSingleClient ? referrals[ 0 ]?.client?.email : undefined,
		} );
	};

	// Referrals supply each row's quantity and commission rate, so offering the
	// download before they arrive would produce a CSV with rows missing.
	const canDownloadCsv = ! isLoading && !! products && !! totalPayouts && totalPayouts > 0;

	return (
		<Grid
			className="referrals-consolidated-views"
			templateColumns="repeat(auto-fit, minmax(240px, 1fr))"
			gap="lg"
		>
			<ConsolidatedStatCard
				value={ formatCurrency( totalPayouts ?? 0, 'USD' ) }
				footerText={
					isSingleClient ? __( 'All payouts for this client' ) : __( 'All time referral payouts' )
				}
				footerAction={
					canDownloadCsv ? (
						<Button variant="link" onClick={ handleDownloadCsv }>
							{ __( 'Download CSV' ) }
						</Button>
					) : undefined
				}
				popoverTitle={ __( 'Total payouts' ) }
				popoverContent={
					<Stack direction="column" gap="md">
						<Text>{ __( 'The exact amount your agency has been paid out for referrals.' ) }</Text>
						<Text>
							<InlineSupportLink
								supportLink={ AGENCY_EARNINGS_LEARN_MORE_LINK }
								forceOpenInHelpCenter
							>
								{ __( 'Learn more' ) }
							</InlineSupportLink>
						</Text>
					</Stack>
				}
				isLoading={ isLoading || isLoadingCommissionPayout }
			/>
			<PayoutCards
				isFetching={ !! isLoading }
				previousQuarterExpectedCommission={ previousQuarterExpectedCommission }
				currentQuarterExpectedCommission={ currentQuarterExpectedCommission }
				locale={ locale }
			/>
			<ConsolidatedStatCard
				value={ pendingOrders }
				footerText={ __( 'Pending referral orders' ) }
				popoverTitle={ __( 'Pending orders' ) }
				popoverContent={
					<Stack direction="column" gap="md">
						<Text>{ __( 'These are the number of pending referrals (unpaid carts).' ) }</Text>
						<Text>
							<InlineSupportLink
								supportLink={ AGENCY_EARNINGS_LEARN_MORE_LINK }
								forceOpenInHelpCenter
							>
								{ __( 'Learn more' ) }
							</InlineSupportLink>
						</Text>
					</Stack>
				}
				isLoading={ isLoading }
			/>
		</Grid>
	);
}
