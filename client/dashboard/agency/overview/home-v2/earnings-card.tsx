import { agencyWooPaymentsDataQuery, referralsQuery } from '@automattic/api-queries';
import { formatCurrency } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../app/locale';
import RouterLinkButton from '../../../components/router-link-button';
import { Text } from '../../../components/text';
import useConsolidatedPayoutData from '../../earn/referrals/hooks/use-consolidated-payout-data';
import {
	getCurrentCycleActivityWindow,
	getCurrentCyclePayoutDate,
} from '../../earn/referrals/lib/get-next-payout-date';
import useWooPaymentsStoreCount from '../use-woopayments-store-count';
import { MoneyCard, MoneyRow } from './money-card';
import QuarterChart, { type QuarterBar } from './quarter-chart';
import type { RecordTracksEvent } from '../../tiers/types';
import type { Agency } from '@automattic/api-core';

const formatAmount = ( value: number ) => formatCurrency( value, 'USD', { stripZeros: true } );

const formatMonth = ( date: Date, locale: string ) =>
	new Intl.DateTimeFormat( locale, { month: 'short' } ).format( date );

const formatDay = ( date: Date, locale: string ) =>
	new Intl.DateTimeFormat( locale, { month: 'long', day: 'numeric' } ).format( date );

const MAX_PAST_QUARTERS = 4;
/** Early in a quarter there's too little to project from; never scale up by more than this. */
const MIN_SHARE_OF_QUARTER = 0.25;
/** Earnings are paid out once a quarter's total reaches $50. */
const PAYOUT_MINIMUM = 50;

/** `YYYY-Qn` for the quarter holding `date`, `back` quarters earlier. */
function getQuarterKey( date: Date, back = 0 ) {
	const index = date.getFullYear() * 4 + Math.floor( date.getMonth() / 3 ) - back;
	return `${ Math.floor( index / 4 ) }-Q${ ( index % 4 ) + 1 }`;
}

/**
 * Next quarter, estimated from this one: what's come in so far, at the same pace for a whole
 * quarter. Referral subscriptions and store sales mostly recur, so the pace is the best guess.
 */
function estimateNextQuarter( soFar: number, now: Date, start: Date, finish: Date ) {
	const end = new Date( finish.getFullYear(), finish.getMonth(), finish.getDate() + 1 );
	const share = ( now.getTime() - start.getTime() ) / ( end.getTime() - start.getTime() );
	return soFar / Math.min( Math.max( share, MIN_SHARE_OF_QUARTER ), 1 );
}

/**
 * What the agency is paid: this quarter so far, referrals and WooPayments together, and when it
 * arrives, over a chart of the quarters before it and an estimate for the next one. Each source
 * is a row that opens its own page for the detail.
 */
export default function EarningsCard( {
	agencyId,
	referralsHref,
	woopaymentsHref,
	history,
	needsPayoutDetails,
	recordTracksEvent,
}: {
	/** No payout details on file yet, so nothing can be paid out (the dashboard's notice, moved in here). */
	needsPayoutDetails?: boolean;
	/** Closed quarters before last quarter (proposed API field). */
	history?: Agency[ 'commission_history' ];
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
	const { currentQuarterExpectedCommission, previousQuarterExpectedCommission, pendingOrders } =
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

	const previousTotal =
		previousQuarterExpectedCommission +
		( wooPaymentsData?.data?.estimated?.previous_quarter?.payout ?? 0 );
	const past: QuarterBar[] = [
		...( history ?? [] ).map( ( item ) => ( {
			quarter: item.quarter,
			amount: item.referrals + item.woopayments,
			kind: 'past' as const,
		} ) ),
		...( previousTotal > 0 || history?.length
			? [ { quarter: getQuarterKey( now, 1 ), amount: previousTotal, kind: 'past' as const } ]
			: [] ),
	].slice( -MAX_PAST_QUARTERS );
	const bars: QuarterBar[] =
		total > 0
			? [
					...past,
					{ quarter: getQuarterKey( now ), amount: total, kind: 'current' },
					{
						quarter: getQuarterKey( now, -1 ),
						amount: estimateNextQuarter( total, now, activity.start, activity.finish ),
						kind: 'estimate',
					},
				]
			: [];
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
			subtitle={
				// Under the $50 minimum: how far from a payout, not a payout that won't come.
				total > 0 && total < PAYOUT_MINIMUM
					? sprintf(
							/* translators: 1: an amount, e.g. $14; 2: a payout date, e.g. March 2 */
							__( 'So far this quarter. %1$s more and it pays out %2$s.' ),
							formatAmount( Math.ceil( PAYOUT_MINIMUM - total ) ),
							formatDay( payoutDate, locale )
						)
					: sprintf(
							/* translators: %s is a payout date, e.g. March 2 */
							__( 'So far this quarter. Pays out %s.' ),
							formatDay( payoutDate, locale )
						)
			}
			visual={ bars.length > 0 && ! isLoading ? <QuarterChart bars={ bars } /> : undefined }
			notice={
				needsPayoutDetails && (
					<>
						<Text size={ 13 } lineHeight="20px">
							{ __( 'Add your payout details so we can pay you.' ) }
						</Text>
						<RouterLinkButton
							to="/payout-settings"
							variant="link"
							onClick={ () =>
								recordTracksEvent?.( 'calypso_a4a_home_v2_earnings_row_click', {
									source: 'payout-details',
								} )
							}
						>
							{ __( 'Add payout details' ) }
						</RouterLinkButton>
					</>
				)
			}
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
