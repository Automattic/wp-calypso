import { formatNumber } from '@automattic/number-formatters';
import { useTranslate } from 'i18n-calypso';
import { useMemo, useLayoutEffect } from 'react';
import Main from 'calypso/my-sites/stats/components/stats-main';
import { useShouldGateStats } from 'calypso/my-sites/stats/hooks/use-should-gate-stats';
import {
	useStatsBreadcrumbTrail,
	recordCurrentScreen,
} from 'calypso/my-sites/stats/hooks/use-stats-navigation-history';
import DownloadCsv from 'calypso/my-sites/stats/stats-download-csv';
import DownloadCsvUpsell from 'calypso/my-sites/stats/stats-download-csv-upsell';
import { useSelector } from 'calypso/state';
import { getSelectedSiteId, getSelectedSiteSlug } from 'calypso/state/ui/selectors';
import { STATS_FEATURE_DOWNLOAD_CSV } from '../constants';
import { isRateKnown, toCount } from '../features/modules/stats-emails/is-rate-known';
import {
	TooltipWrapper,
	OpensTooltipContent,
	ClicksTooltipContent,
} from '../features/modules/stats-emails/tooltips';
import useStatsStrings from '../hooks/use-stats-strings';
import StatsModule from '../stats-module';
import PageViewTracker from '../stats-page-view-tracker';
import '../summary/style.scss';
import '../stats-module/summary-nav.scss';
import '../features/modules/stats-emails/style.scss';

export function modifyEmailSummaryCsvRow( row, data ) {
	if ( ! Array.isArray( row ) || row.length === 0 ) {
		return row;
	}

	const [ label, ...rest ] = row;
	if ( data?.tracking_disabled ) {
		const [ , ...trailing ] = rest;
		return [ label, '', '', ...trailing ];
	}

	return [ label, data.opens_rate, ...rest ];
}

// Inner component that records the current screen before the wrapper reads breadcrumb trail.
// useLayoutEffect fires before the parent wrapper's useEffect in useStatsBreadcrumbTrail,
// ensuring the navigation history is updated before the breadcrumb trail is read.
const StatsEmailSummaryInner = ( { period, query, context, breadcrumbTrail } ) => {
	const StatsStrings = useStatsStrings();
	const translate = useTranslate();
	const siteId = useSelector( getSelectedSiteId );
	const siteSlug = useSelector( ( state ) => getSelectedSiteSlug( state, siteId ) );
	const shouldGateCsvDownloads = useShouldGateStats( STATS_FEATURE_DOWNLOAD_CSV );

	// TODO: align with all summary pages.
	const navigationItems = useMemo( () => {
		const title = translate( 'Emails' );
		const localizedTabNames = {
			traffic: translate( 'Traffic' ),
			insights: translate( 'Insights' ),
			store: translate( 'Store' ),
			ads: translate( 'Ads' ),
			subscribers: translate( 'Subscribers' ),
		};
		const possibleBackLinks = {
			traffic: '/stats/day/',
			insights: '/stats/insights/',
			store: '/stats/store/',
			ads: '/stats/ads/',
			subscribers: '/stats/subscribers/',
		};
		// We track the parent tab via sessionStorage.
		const lastClickedTab = sessionStorage.getItem( 'jp-stats-last-tab' );
		const backLabel = localizedTabNames[ lastClickedTab ] || localizedTabNames.traffic;
		let backLink = possibleBackLinks[ lastClickedTab ] || possibleBackLinks.traffic;
		// Append the domain as needed.
		const domain = siteSlug;
		if ( domain?.length > 0 ) {
			backLink += domain;
		}

		// Wrap it up!
		return [ { label: backLabel, href: backLink }, { label: title } ];
	}, [ translate, siteSlug ] );

	useLayoutEffect( () => {
		recordCurrentScreen( 'emailsummary', {
			queryParams: context.query,
			period: period.period,
		} );
	}, [ context.query, period.period ] );

	const downloadCsvElement = shouldGateCsvDownloads ? (
		<DownloadCsvUpsell siteId={ siteId } borderless />
	) : (
		<DownloadCsv
			statType="statsEmailsSummary"
			path="emails"
			query={ query }
			period={ period }
			includeDates={ false }
			headers={ [ 'title', 'opens_rate', 'unique_clicks', 'link' ] }
			rowModifierFn={ modifyEmailSummaryCsvRow }
		/>
	);

	return (
		<Main
			fullWidthLayout
			breadcrumbs={ [
				...breadcrumbTrail.map( ( item ) => ( { label: item.label, to: item.url } ) ),
				{ label: navigationItems[ 1 ].label },
			] }
			pageActions={ <div className="stats-module__header-nav-button">{ downloadCsvElement }</div> }
		>
			<PageViewTracker path="/stats/emails/:site" title="Stats > Emails" />
			<div className="stats stats-summary-view">
				<div id="my-stats-content" className="stats-summary-view stats-summary__positioned">
					<div className="stats-summary-nav">
						<div className="stats-summary-nav__header">
							<div>
								<div className="stats-section-title">
									<h3>{ translate( 'Stats for Emails' ) }</h3>
								</div>
							</div>
						</div>
					</div>

					<StatsModule
						additionalColumns={ {
							header: (
								<>
									<span>{ translate( 'Opens' ) }</span>
									<span>{ translate( 'Open rate' ) }</span>
									<span>{ translate( 'Clicks' ) }</span>
								</>
							),
							body: ( item ) => {
								const trackingDisabled = Boolean( item.tracking_disabled );
								const opens = toCount( item.opens );
								const rateKnown =
									! trackingDisabled &&
									isRateKnown( {
										uniques: toCount( item.unique_opens ),
										totals: opens,
										sends: toCount( item.total_sends ),
									} );
								let openRateValue = '—';
								if ( trackingDisabled ) {
									openRateValue = translate( 'Tracking off' );
								} else if ( rateKnown ) {
									openRateValue = `${ formatNumber( item.opens_rate ?? 0, {
										numberFormatOptions: {
											maximumFractionDigits: 2,
										},
									} ) }%`;
								}
								return (
									<>
										<span>{ trackingDisabled ? '—' : formatNumber( opens ) }</span>
										<span>
											<TooltipWrapper
												value={ openRateValue }
												item={ item }
												TooltipContent={ OpensTooltipContent }
											/>
										</span>
										<span>{ trackingDisabled ? '—' : formatNumber( toCount( item.clicks ) ) }</span>
									</>
								);
							},
						} }
						path="emails"
						moduleStrings={ { ...StatsStrings.emails, title: '' } }
						period={ period }
						query={ query }
						statType="statsEmailsSummary"
						mainItemLabel={ translate( 'Latest Emails' ) }
						hideSummaryLink
						metricLabel={ translate( 'Click rate' ) }
						valueField="clicks_rate"
						formatValue={ ( value, item ) => {
							if ( item?.tracking_disabled ) {
								return (
									<TooltipWrapper
										value={ translate( 'Tracking off' ) }
										item={ item }
										TooltipContent={ ClicksTooltipContent }
									/>
								);
							}
							if ( item?.clicks !== undefined ) {
								const rateKnown = isRateKnown( {
									uniques: toCount( item.unique_clicks ),
									totals: toCount( item.clicks ),
									sends: toCount( item.total_sends ),
								} );
								return (
									<TooltipWrapper
										value={
											rateKnown
												? `${ formatNumber( item.clicks_rate ?? 0, {
														numberFormatOptions: {
															maximumFractionDigits: 2,
														},
													} ) }%`
												: '—'
										}
										item={ item }
										TooltipContent={ ClicksTooltipContent }
									/>
								);
							}
							return <span>{ value }</span>;
						} }
						listItemClassName="stats__summary--narrow-mobile"
						className="stats-emails--four-columns"
					/>
				</div>
			</div>
		</Main>
	);
};

// TODO: `query` was never passed from outside or defined in scope. Adding it to avoid a lint error.
const StatsEmailSummary = ( props ) => {
	const breadcrumbTrail = useStatsBreadcrumbTrail();

	return <StatsEmailSummaryInner { ...props } breadcrumbTrail={ breadcrumbTrail } />;
};

export default StatsEmailSummary;
