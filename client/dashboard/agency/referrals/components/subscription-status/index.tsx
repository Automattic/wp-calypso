import { sprintf, __ } from '@wordpress/i18n';
import { Badge, Stack } from '@wordpress/ui';
import { Infotip } from '../../../../components/infotip';
import { getReferralDisplayStatus, getReferralStatus } from '../../utils/referral-status';
import type { Referral } from '@automattic/api-core';

export default function SubscriptionStatus( { item }: { item: Referral } ) {
	if ( ! item.referrals.length ) {
		return null;
	}

	const now = Date.now();
	const { pendingCount, expiredCount, activeCount, canceledCount, archivedCount, overallStatus } =
		item.referrals.reduce(
			( acc, referral ) => {
				const status = getReferralDisplayStatus( referral, now );
				if ( status === 'pending' ) {
					acc.pendingCount++;
				}
				if ( status === 'expired' ) {
					acc.expiredCount++;
				}
				if ( status === 'active' ) {
					acc.activeCount++;
				}
				if ( status === 'canceled' ) {
					acc.canceledCount++;
				}
				if ( status === 'archived' ) {
					acc.archivedCount++;
				}

				if ( ! acc.overallStatus ) {
					acc.overallStatus = status;
				} else if ( acc.overallStatus !== status ) {
					acc.overallStatus = 'mixed';
				}

				return acc;
			},
			{
				pendingCount: 0,
				expiredCount: 0,
				activeCount: 0,
				canceledCount: 0,
				archivedCount: 0,
				overallStatus: '',
			}
		);

	const status = overallStatus || 'mixed';
	const { status: statusText, type } = getReferralStatus( status );

	const badge = <Badge intent={ type }>{ statusText }</Badge>;

	if ( status !== 'mixed' ) {
		return badge;
	}

	const breakdown = [
		activeCount > 0 &&
			sprintf( /* translators: %d is a count of referrals */ __( 'Active: %d' ), activeCount ),
		pendingCount > 0 &&
			sprintf( /* translators: %d is a count of referrals */ __( 'Pending: %d' ), pendingCount ),
		expiredCount > 0 &&
			sprintf( /* translators: %d is a count of referrals */ __( 'Expired: %d' ), expiredCount ),
		canceledCount > 0 &&
			sprintf( /* translators: %d is a count of referrals */ __( 'Canceled: %d' ), canceledCount ),
		archivedCount > 0 &&
			sprintf( /* translators: %d is a count of referrals */ __( 'Archived: %d' ), archivedCount ),
	]
		.filter( Boolean )
		.join( ', ' );

	return (
		<Stack gap="xs" align="center">
			{ badge }
			<Infotip>{ breakdown }</Infotip>
		</Stack>
	);
}
