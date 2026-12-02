import { agencyWooPaymentsDataQuery, referralsQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../app/locale';
import useConsolidatedPayoutData from '../../earn/referrals/hooks/use-consolidated-payout-data';
import {
	getCurrentCycleActivityWindow,
	getCurrentCyclePayoutDate,
} from '../../earn/referrals/lib/get-next-payout-date';
import useWooPaymentsStoreCount from '../use-woopayments-store-count';
import { MoneyCard, MoneyRow } from './money-card';
import type { RecordTracksEvent } from '../../tiers/types';

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

const formatMonth = ( date: Date, locale: string ) =>
	new Intl.DateTimeFormat( locale, { month: 'short' } ).format( date );

const formatDay = ( date: Date, locale: string ) =>
	new Intl.DateTimeFormat( locale, { month: 'long', day: 'numeric' } ).format( date );

/**
 * What the agency is paid this quarter, referrals and WooPayments together, and when it arrives.
 * Each source is a row that opens its own page for the detail.
 */
export default function EarningsCard( {
	agencyId,
	referralsHref,
	woopaymentsHref,
	recordTracksEvent,
}: {
	agencyId: number;
	referralsHref: string;
	woopaymentsHref: string;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const locale = useLocale();
	const { data: referrals = [], isLoading: isLoadingReferrals } = useQuery( {
		...referralsQuery( agencyId ),
		enabled: !! agencyId,
	} );
	const { currentQuarterExpectedCommission, pendingOrders } =
		useConsolidatedPayoutData( referrals );
	const { storeCount, isLoading: isLoadingStores } = useWooPaymentsStoreCount( agencyId );
	const { data: wooPaymentsData, isPending: isPendingWoo } = useQuery( {
		...agencyWooPaymentsDataQuery( agencyId ),
		enabled: !! agencyId && storeCount > 0,
	} );
	const isLoading = isLoadingReferrals || isLoadingStores || ( storeCount > 0 && isPendingWoo );

	const quarter = wooPaymentsData?.data?.estimated?.current_quarter;
	const wooEarnings = quarter?.payout ?? 0;
	const total = currentQuarterExpectedCommission + wooEarnings;

	const now = new Date();
	const activity = getCurrentCycleActivityWindow( now );
	const payoutDate = getCurrentCyclePayoutDate( now );
	const paying = referrals.filter( ( referral ) =>
		referral.referralStatuses.includes( 'active' )
	).length;

	const referralSummary =
		paying || pendingOrders
			? [
					paying &&
						sprintf(
							/* translators: %d is a number of referrals */
							_n( '%d paying', '%d paying', paying ),
							paying
						),
					pendingOrders &&
						sprintf(
							/* translators: %d is a number of referrals */
							_n( '%d waiting on the client', '%d waiting on the client', pendingOrders ),
							pendingOrders
						),
				]
					.filter( Boolean )
					.join( ', ' )
			: __( '50% on Jetpack and Woo extensions, 20% on hosting' );

	const storeSummary = storeCount
		? sprintf(
				/* translators: 1: number of stores, 2: store sales this quarter, e.g. $32,000 */
				_n( '%1$d store, %2$s in sales', '%1$d stores, %2$s in sales', storeCount ),
				storeCount,
				formatAmount( quarter?.tpv ?? 0 )
			)
		: __( '0.05% of sales on client stores you connect' );

	return (
		<MoneyCard
			title={ __( 'Your earnings' ) }
			period={ sprintf(
				/* translators: 1: first month of the quarter, 2: last month, e.g. Oct to Dec */
				__( '%1$s to %2$s' ),
				formatMonth( activity.start, locale ),
				formatMonth( activity.finish, locale )
			) }
			total={ formatAmount( total ) }
			isLoading={ isLoading }
			subtitle={ sprintf(
				/* translators: %s is a payout date, e.g. March 2 */
				__( 'Estimated. Pays out %s.' ),
				formatDay( payoutDate, locale )
			) }
			footnote={ __( 'Paid quarterly, 60 days after the quarter ends, once you’ve earned $50.' ) }
		>
			<MoneyRow
				label={ __( 'Referrals' ) }
				detail={ referralSummary }
				amount={ formatAmount( currentQuarterExpectedCommission ) }
				isLoading={ isLoading }
				to={ referralsHref }
				onClick={ () =>
					recordTracksEvent?.( 'calypso_a4a_home_v2_earnings_row_click', { source: 'referrals' } )
				}
			/>
			<MoneyRow
				label={ __( 'WooPayments' ) }
				detail={ storeSummary }
				amount={ formatAmount( wooEarnings ) }
				isLoading={ isLoading }
				to={ woopaymentsHref }
				onClick={ () =>
					recordTracksEvent?.( 'calypso_a4a_home_v2_earnings_row_click', { source: 'woopayments' } )
				}
			/>
		</MoneyCard>
	);
}
