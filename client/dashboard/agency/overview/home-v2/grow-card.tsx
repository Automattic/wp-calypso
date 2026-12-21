import { __, _n, sprintf } from '@wordpress/i18n';
import { PROGRAM_INCENTIVES_URL } from '../constants';
import { getContent } from '../growth-card';
import useWooPaymentsStoreCount from '../use-woopayments-store-count';
import { MoneyCard, MoneyRow } from './money-card';
import type { RecordTracksEvent } from '../../tiers/types';

export type Links = Parameters< typeof getContent >[ 2 ];

/**
 * Premier's Home card beside the money pair: no tier left to reach, so the three benefits to
 * use, each marked done once it's in use. Below Premier the ways to grow are rows of the
 * influenced revenue card instead.
 */
export default function GrowCard( {
	agencyId,
	capabilities,
	hasPartnerDirectoryListing,
	links,
	recordTracksEvent,
}: {
	agencyId: number;
	capabilities?: string[];
	hasPartnerDirectoryListing?: boolean;
	links: Links;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const { storeCount, isLoading: isLoadingStores } = useWooPaymentsStoreCount( agencyId );
	const can = ( capability: string ) => ! capabilities || capabilities.includes( capability );
	const track = ( id: string ) =>
		recordTracksEvent?.( 'calypso_a4a_overview_growth_action_click', {
			action_id: id,
			agency_tier: 'premier-partner',
		} );

	const benefits = [
		can( 'a4a_read_partner_directory' ) && {
			id: 'partner-directory',
			isDone: !! hasPartnerDirectoryListing,
			label: hasPartnerDirectoryListing
				? __( 'Listed in the Partner Directory' )
				: __( 'Get listed in the Partner Directory' ),
			detail: hasPartnerDirectoryListing
				? __( 'Clients looking for an agency can find you' )
				: __( 'Receive vetted leads across WordPress.com, Woo, Jetpack & Pressable' ),
			to: links.partnerDirectory,
		},
		can( 'a4a_read_referrals' ) && {
			id: 'set-up-woopayments',
			isDone: storeCount > 0,
			label:
				storeCount > 0
					? sprintf(
							/* translators: %d is a number of client stores */
							_n( 'WooPayments on %d store', 'WooPayments on %d stores', storeCount ),
							storeCount
						)
					: __( 'Set up WooPayments on more stores' ),
			detail: __( '$1 toward your tier per $100 in sales' ),
			to: links.woopayments,
		},
		{
			id: 'marketing-development-funds',
			isDone: false,
			label: __( 'Use your Marketing Development Funds' ),
			detail: __( 'Co-fund campaigns with us' ),
			href: PROGRAM_INCENTIVES_URL,
		},
	].filter( ( benefit ) => !! benefit ) as {
		id: string;
		isDone: boolean;
		label: string;
		detail: string;
		to?: string;
		href?: string;
	}[];
	const inUse = benefits.filter( ( benefit ) => benefit.isDone ).length;

	return (
		<MoneyCard
			title={ __( 'Get the most from Premier' ) }
			isLoading={ isLoadingStores }
			subtitle={
				inUse > 0
					? sprintf(
							/* translators: 1: benefits in use, 2: all the benefits */
							__( '%1$d of %2$d benefits in use.' ),
							inUse,
							benefits.length
						)
					: __(
							'You’re a Premier Partner. Make sure you’re getting leads and using every benefit.'
						)
			}
		>
			{ benefits.map( ( benefit ) => (
				<MoneyRow
					key={ benefit.id }
					label={ benefit.label }
					detail={ benefit.detail }
					amount={ benefit.isDone ? __( 'Done' ) : undefined }
					to={ benefit.to }
					href={ benefit.href }
					onClick={ () => track( benefit.id ) }
				/>
			) ) }
		</MoneyCard>
	);
}
