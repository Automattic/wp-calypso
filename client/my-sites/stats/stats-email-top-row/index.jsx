import { Gridicon } from '@automattic/components';
import { Icon, send, seen, link } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import moment from 'moment';
import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import {
	isRateKnown,
	toCount,
} from 'calypso/my-sites/stats/features/modules/stats-emails/is-rate-known';
import { PERIOD_ALL_TIME } from 'calypso/state/stats/emails/constants';
import {
	getEmailStatsNormalizedData,
	isRequestingEmailStats,
} from 'calypso/state/stats/emails/selectors';
import TopCard from './top-card';
import '../components/highlight-cards/style.scss';
import './style.scss';

export default function StatsEmailTopRow( { siteId, postId, statType, className, post } ) {
	const translate = useTranslate();

	const counts = useSelector( ( state ) =>
		getEmailStatsNormalizedData( state, siteId, postId, PERIOD_ALL_TIME, statType, '', 'rate' )
	);
	const isRequesting = useSelector( ( state ) =>
		isRequestingEmailStats( state, siteId, postId, PERIOD_ALL_TIME, statType )
	);

	/**
	 * Only show email stats if post was published more than 5 minutes ago.
	 */
	const now = moment();
	const emailIsSending = post?.date ? now.diff( moment( post?.date ), 'minutes' ) < 5 : false;

	const boxes = useMemo( () => {
		const trackingDisabled = Boolean( counts?.tracking_disabled );
		switch ( statType ) {
			case 'opens': {
				let openRateValue = null;
				if ( trackingDisabled ) {
					openRateValue = translate( 'Tracking off' );
				} else if (
					isRateKnown( {
						uniques: toCount( counts?.unique_opens ),
						totals: toCount( counts?.total_opens ),
						sends: toCount( counts?.total_sends ),
					} )
				) {
					openRateValue = `${ Math.round( ( counts.opens_rate ?? 0 ) * 100 ) }%`;
				}
				return (
					<>
						<TopCard
							heading={ translate( 'Total emails sent' ) }
							value={ counts?.total_sends ?? 0 }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'total_sends' ) }
							icon={ <Icon icon={ send } /> }
							emailIsSending={ emailIsSending }
						/>
						<TopCard
							heading={ translate( 'Total opens' ) }
							value={ trackingDisabled ? null : ( counts?.total_opens ?? 0 ) }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'total_opens' ) }
							icon={ <Icon icon={ seen } /> }
						/>
						{ /* Three states: uniques known (> 0) show; a true zero (no opens at
						     all) shows 0; opens recorded but none attributable means the
						     unique count is unknown, so the card hides. When tracking is off,
						     the card stays in place with a dash to match Total opens. */ }
						{ isRequesting ||
						trackingDisabled ||
						counts?.unique_opens > 0 ||
						counts?.total_opens === 0 ? (
							<TopCard
								heading={ translate( 'Unique opens' ) }
								value={ trackingDisabled ? null : ( counts?.unique_opens ?? 0 ) }
								isLoading={ isRequesting && ! counts?.hasOwnProperty( 'unique_opens' ) }
								icon={ <Icon icon={ seen } /> }
							/>
						) : null }
						<TopCard
							heading={ translate( 'Open rate' ) }
							value={ openRateValue }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'opens_rate' ) }
							icon={ <Gridicon icon="trending" /> }
							emailIsSending={ ! trackingDisabled && emailIsSending }
							isTrackingDisabled={ trackingDisabled }
						/>
					</>
				);
			}
			case 'clicks': {
				let clickRateValue = null;
				if ( trackingDisabled ) {
					clickRateValue = translate( 'Tracking off' );
				} else if (
					isRateKnown( {
						uniques: toCount( counts?.unique_clicks ),
						totals: toCount( counts?.total_clicks ),
						sends: toCount( counts?.total_sends ),
					} )
				) {
					clickRateValue = `${ Math.round( ( counts.clicks_rate ?? 0 ) * 100 ) }%`;
				}
				return (
					<>
						<TopCard
							heading={ translate( 'Total emails sent' ) }
							value={ counts?.total_sends ?? null }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'total_sends' ) }
							icon={ <Icon icon={ send } /> }
							emailIsSending={ emailIsSending }
						/>
						<TopCard
							heading={ translate( 'Total clicks' ) }
							value={ trackingDisabled ? null : ( counts?.total_clicks ?? 0 ) }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'total_clicks' ) }
							icon={ <Icon icon={ link } /> }
						/>
						{ /* Same states as Unique opens: known, true zero, tracking off, or unknown. */ }
						{ isRequesting ||
						trackingDisabled ||
						counts?.unique_clicks > 0 ||
						counts?.total_clicks === 0 ? (
							<TopCard
								heading={ translate( 'Unique clicks' ) }
								value={ trackingDisabled ? null : ( counts?.unique_clicks ?? 0 ) }
								isLoading={ isRequesting && ! counts?.hasOwnProperty( 'unique_clicks' ) }
								icon={ <Icon icon={ link } /> }
							/>
						) : null }
						<TopCard
							heading={ translate( 'Click rate' ) }
							value={ clickRateValue }
							isLoading={ isRequesting && ! counts?.hasOwnProperty( 'clicks_rate' ) }
							icon={ <Gridicon icon="trending" /> }
							isTrackingDisabled={ trackingDisabled }
						/>
					</>
				);
			}
			default:
				return null;
		}
	}, [ statType, counts, translate, isRequesting, emailIsSending ] );

	return (
		<div className={ clsx( 'stats-email-open-top-row', className ?? null ) }>
			<div className="highlight-cards-list">{ boxes }</div>
		</div>
	);
}
