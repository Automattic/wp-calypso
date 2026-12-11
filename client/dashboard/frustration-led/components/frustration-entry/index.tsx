import { __ } from '@wordpress/i18n';
import { backup, chartBar, code, globe, plugins } from '@wordpress/icons';
import Grid from '../../../components/grid';
import OverviewCard from '../../../components/overview-card';
import { hasHostingFeature } from '../../../utils/site-features';
import { getDeveloperTools, getFrustrations, getPlanState } from '../../tools';
import type { Site } from '@automattic/api-core';

const ICONS = { domain: globe, plugins, break: backup, slow: chartBar, control: code };

// The Overview shows three, in this order, so the first screen is not a wall of cards.
const ORDER = [ 'domain', 'plugins', 'slow', 'control', 'break' ];
const MAX_CARDS = 3;

/**
 * Where a site with locked tools meets the landing pages: one standard upsell Overview card per
 * problem it has, in place of the stack of upgrade cards.
 */
export function FrustrationEntry( { site }: { site: Site } ) {
	const tools = getDeveloperTools();
	const isExpired = getPlanState( site ) === 'expired';
	const isPaid = getPlanState( site ) === 'paid';
	const items = getFrustrations()
		.filter( ( item ) => ! ( item.freeOnly && isPaid ) )
		.filter( ( item ) =>
			tools.some(
				( tool ) => item.toolIds.includes( tool.id ) && ! hasHostingFeature( site, tool.feature )
			)
		)
		.sort( ( a, b ) => ORDER.indexOf( a.id ) - ORDER.indexOf( b.id ) )
		.slice( 0, MAX_CARDS );

	if ( ! items.length ) {
		return null;
	}

	return (
		<Grid templateColumns="repeat( auto-fit, minmax( 260px, 1fr ) )" gap="xl">
			{ items.map( ( item ) => (
				<OverviewCard
					key={ item.id }
					icon={ ICONS[ item.id ] }
					intent="upsell"
					title={ isExpired ? __( 'Plan ended' ) : item.card.label }
					heading={ item.card.heading }
					description={ item.card.description }
					link={ `/sites/${ site.slug }/fix/${ item.id }` }
					tracksId={ `site-frustration-card-${ item.id }` }
					upsellFeatureId={ item.id }
				/>
			) ) }
		</Grid>
	);
}
