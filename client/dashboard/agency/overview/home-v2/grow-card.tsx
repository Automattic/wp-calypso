import { formatCurrency } from '@automattic/number-formatters';
import { __ } from '@wordpress/i18n';
import { TARGET_INFLUENCED_REVENUE } from '../../tiers/constants';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { getNextTier } from '../../tiers/influenced-revenue';
import { getContent, type GrowthItem } from '../growth-card';
import { MoneyCard, MoneyRow } from './money-card';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';

export type Links = Parameters< typeof getContent >[ 2 ];

/** The ways to grow for this tier, without the ones this user can't act on. */
export function getGrowItems(
	tierId: AgencyTierType | undefined,
	links: Links,
	capabilities?: string[],
	hasPartnerDirectoryListing?: boolean
) {
	const tier = getCurrentAgencyTier( tierId );
	const content = getContent( false, tier?.level ?? 0, links, hasPartnerDirectoryListing );
	const canActOn = ( item: GrowthItem ) => {
		if ( ! item.requiredCapability || ! capabilities ) {
			return true;
		}
		const required = Array.isArray( item.requiredCapability )
			? item.requiredCapability
			: [ item.requiredCapability ];
		return required.some( ( capability ) => capabilities.includes( capability ) );
	};
	return {
		title: content.title,
		description: content.description,
		items: content.items.filter( canActOn ),
	};
}

/**
 * Premier's Home card beside the money pair: no tier left to reach, so the ways to get the most
 * from it. Below Premier the ways to grow are rows of the influenced revenue card instead.
 */
export default function GrowCard( {
	tierId,
	influencedRevenue,
	capabilities,
	hasPartnerDirectoryListing,
	links,
	recordTracksEvent,
}: {
	tierId?: AgencyTierType;
	influencedRevenue: number;
	capabilities?: string[];
	hasPartnerDirectoryListing?: boolean;
	links: Links;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const tier = getCurrentAgencyTier( tierId );
	const content = getGrowItems( tierId, links, capabilities, hasPartnerDirectoryListing );
	const items = content.items;
	if ( ! items.length ) {
		return null;
	}

	const nextTier = tier ? getNextTier( tier ) : undefined;
	const target = nextTier ? TARGET_INFLUENCED_REVENUE[ nextTier.id ] : undefined;
	const remaining = target ? Math.max( target - influencedRevenue, 0 ) : undefined;

	return (
		<MoneyCard
			title={ content.title }
			total={
				remaining !== undefined
					? formatCurrency( remaining, 'USD', { stripZeros: true } )
					: undefined
			}
			totalSuffix={ remaining !== undefined ? __( 'to go' ) : undefined }
			subtitle={ remaining !== undefined ? __( 'Every path below counts.' ) : content.description }
		>
			{ items.map( ( item ) => (
				<MoneyRow
					key={ item.id }
					label={ item.title }
					detail={ item.description }
					to={ item.isExternal ? undefined : item.href }
					href={ item.isExternal ? item.href : undefined }
					onClick={ () =>
						recordTracksEvent?.( 'calypso_a4a_overview_growth_action_click', {
							action_id: item.id,
							agency_tier: tier?.id,
						} )
					}
				/>
			) ) }
		</MoneyCard>
	);
}
