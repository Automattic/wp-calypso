import { agencyMigrationCommissionSitesQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { selectCommissionSites } from '../../earn/migrations/lib/select-commission-sites';
import useWooPaymentsStoreCount from '../use-woopayments-store-count';
import { MoneyCard, MoneyRow } from './money-card';
import { AddSitesButton } from './setup-cards';
import type { RecordTracksEvent } from '../../tiers/types';

const formatCount = ( value: number ) => value.toLocaleString();

/**
 * The client sites behind the earnings: how many the agency runs, how many it moved to
 * Automattic hosting, and how many stores take payments through WooPayments.
 */
export default function SitesCard( {
	agencyId,
	sitesHref,
	migrationsHref,
	woopaymentsHref,
	recordTracksEvent,
}: {
	agencyId: number;
	sitesHref: string;
	migrationsHref: string;
	woopaymentsHref: string;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	// Every agency site, with which ones were moved here for the migration commission.
	const { data: sites, isLoading: isLoadingSites } = useQuery( {
		...agencyMigrationCommissionSitesQuery( agencyId ),
		refetchOnWindowFocus: false,
	} );
	const { storeCount, isLoading: isLoadingStores } = useWooPaymentsStoreCount( agencyId );
	const total = sites?.length ?? 0;
	const moved = sites ? selectCommissionSites( sites ).length : 0;
	const track = ( id: string ) =>
		recordTracksEvent?.( 'calypso_a4a_home_v2_action_click', { action_id: id } );

	// None yet: what adding them earns, and the way to add them. Not on a failed request.
	if ( sites !== undefined && total === 0 ) {
		return (
			<MoneyCard
				title={ __( 'Your client sites' ) }
				total={ formatCount( 0 ) }
				subtitle={ __(
					'Add the sites you manage. Every site you move to our hosting earns a migration bonus.'
				) }
			>
				<li className="a4a-home-money__add">
					<AddSitesButton label={ __( 'Add sites' ) } onClick={ () => track( 'sites-add' ) } />
				</li>
			</MoneyCard>
		);
	}

	return (
		<MoneyCard
			title={ __( 'Your client sites' ) }
			total={ formatCount( total ) }
			isLoading={ isLoadingSites }
			subtitle={ __( 'Every site you manage from your dashboard.' ) }
		>
			<MoneyRow
				label={ __( 'Moved to Automattic hosting' ) }
				detail={ __( 'Migration offers pay a bonus for each site you move' ) }
				amount={ formatCount( moved ) }
				isLoading={ isLoadingSites }
				to={ migrationsHref }
				onClick={ () => track( 'sites-moved' ) }
			/>
			<MoneyRow
				label={ __( 'Stores on WooPayments' ) }
				detail={ __( 'Every $100 in sales adds $1 toward your tier' ) }
				amount={ formatCount( storeCount ) }
				isLoading={ isLoadingStores }
				to={ woopaymentsHref }
				onClick={ () => track( 'sites-woopayments' ) }
			/>
			<MoneyRow
				label={ __( 'See all your client sites' ) }
				to={ sitesHref }
				onClick={ () => track( 'sites-all' ) }
			/>
		</MoneyCard>
	);
}
