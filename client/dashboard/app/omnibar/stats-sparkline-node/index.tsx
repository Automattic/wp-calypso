import { siteHourlyViewsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __, _n, sprintf } from '@wordpress/i18n';
import { StatsSparkline } from '../../../components/stats-sparkline';
import { DailyPanel, DailySparkline } from './daily';
import type {
	AdminBarNode,
	AdminBarStatsChart,
	OmnibarHrefResolver,
	OmnibarNode,
} from '@automattic/omnibar';

import './style.scss';

function StatsSparklineNodeContent( { siteId, label }: { siteId: number; label: string } ) {
	const { data: hourlyViews } = useSuspenseQuery( siteHourlyViewsQuery( siteId ) );

	return (
		<>
			<StatsSparkline hourlyViews={ hourlyViews } />
			<span className="wpcom-stats-sparkline-accessible-label">{ label }</span>
		</>
	);
}

/**
 * The daily chart Jetpack asks for while the site's `jetpack-stats-admin-bar-seven-day-chart` flag is on, if well formed.
 */
function getDailyChart( adminBarNode: AdminBarNode ): AdminBarStatsChart | null {
	const chart = adminBarNode.meta?.jetpack_stats_chart;
	return chart && Number.isInteger( chart.days ) && chart.days > 1 && chart.url ? chart : null;
}

function buildDailyNode(
	chart: AdminBarStatsChart,
	siteId: number,
	resolveHref: OmnibarHrefResolver
): Partial< OmnibarNode > {
	return {
		title: undefined,
		label: sprintf(
			/* translators: %d: Number of days. */
			_n( 'Stats for the last %d day', 'Stats for the last %d days', chart.days ),
			chart.days
		),
		className: 'omnibar__stats-sparkline is-daily',
		render: () => <DailySparkline siteId={ siteId } days={ chart.days } />,
		children: [
			{
				id: 'stats-daily-panel',
				disabled: true,
				render: () => <DailyPanel siteId={ siteId } days={ chart.days } />,
			},
			{
				id: 'stats-view-all',
				title: __( 'View all stats' ),
				href: resolveHref( chart.url ),
			},
		],
	};
}

/**
 * Draws the site admin bar's `stats` node, which decides whether the sparkline shows and where it links: 48 hours of hourly views, or daily views with a hover panel when the node asks for them.
 */
export function createStatsSparklineNodeBuilder( {
	siteId,
	resolveHref = ( href ) => href,
}: {
	siteId?: number | null;
	resolveHref?: OmnibarHrefResolver;
} ) {
	return ( adminBarNode: AdminBarNode ): Partial< OmnibarNode > | null => {
		if ( ! siteId ) {
			return null;
		}

		const chart = getDailyChart( adminBarNode );
		if ( chart ) {
			return buildDailyNode( chart, siteId, resolveHref );
		}

		const label = __( 'Views over 48 hours. Click for more Stats.' );

		return {
			title: undefined,
			label,
			className: 'omnibar__stats-sparkline',
			render: () => <StatsSparklineNodeContent siteId={ siteId } label={ label } />,
		};
	};
}
