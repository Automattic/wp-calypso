import { siteHourlyViewsQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { StatsSparkline } from '../../../components/stats-sparkline';
import { SevenDayPanel, SevenDaySparkline } from './seven-day';
import type { AdminBarNode, OmnibarHrefResolver, OmnibarNode } from '@automattic/omnibar';

import './style.scss';

// Jetpack's class for the node of a site whose `jetpack-stats-admin-bar-seven-day-chart` flag is on.
const SEVEN_DAY_CHART_CLASS = 'jp-stats-admin-bar--seven-day';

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
 * The site's own "View all stats" link, which opens Stats on the same 7 days.
 */
function getViewAllHref( adminBarNode: AdminBarNode ) {
	const html = ( adminBarNode.meta as { html?: string } | undefined )?.html;
	const doc = new DOMParser().parseFromString( html || '', 'text/html' );
	return (
		doc.querySelector( '.jp-stats-admin-bar-panel__footer a[href]' )?.getAttribute( 'href' ) ||
		adminBarNode.href
	);
}

function buildSevenDayNode(
	adminBarNode: AdminBarNode,
	siteId: number,
	resolveHref: OmnibarHrefResolver
): Partial< OmnibarNode > {
	const label = __( 'Stats' );

	return {
		title: undefined,
		label,
		className: 'omnibar__stats-sparkline is-seven-day',
		render: () => <SevenDaySparkline siteId={ siteId } label={ label } />,
		children: [
			{
				id: 'stats-seven-day-panel',
				disabled: true,
				render: () => <SevenDayPanel siteId={ siteId } />,
			},
			{
				id: 'stats-view-all',
				title: __( 'View all stats' ),
				href: resolveHref( getViewAllHref( adminBarNode ) ),
			},
		],
	};
}

/**
 * Draws the site admin bar's `stats` node, which decides whether the sparkline shows and where it links: 48 hours of hourly views, or 7 days with a hover panel when the site marks the node for it.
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

		if ( adminBarNode.meta?.class?.split( ' ' ).includes( SEVEN_DAY_CHART_CLASS ) ) {
			return buildSevenDayNode( adminBarNode, siteId, resolveHref );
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
