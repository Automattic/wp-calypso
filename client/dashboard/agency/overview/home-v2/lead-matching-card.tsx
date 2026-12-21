import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { getMatchingPromptCopy } from '../matching-profile-card';
import { MoneyCard, MoneyRow } from './money-card';
import type { RecordTracksEvent } from '../../tiers/types';

/**
 * Lead matching on Home, the size of the cards beside it. Listed but not matched yet: the
 * matching questions. Getting leads: the new ones, the ones waiting on a reply, and wins.
 *
 * Prototype: the API has no lead counts yet, so getting leads is sample data from the
 * prototype controls.
 */
export default function LeadMatchingCard( {
	href,
	answered,
	isGettingLeads,
	agencyId,
	recordTracksEvent,
}: {
	href: string;
	answered: number;
	isGettingLeads?: boolean;
	agencyId?: number;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const copy = getMatchingPromptCopy( answered );
	const track = () =>
		recordTracksEvent?.( 'calypso_a4a_overview_lead_matching_click', { agency_id: agencyId } );

	if ( isGettingLeads ) {
		return (
			<MoneyCard
				title={ __( 'New client leads' ) }
				total="3"
				subtitle={ __(
					'Matched to your preferences: WooCommerce stores and site care, in North America.'
				) }
			>
				<MoneyRow
					label={ __( 'Waiting for your reply' ) }
					detail={ __( 'Reply within 2 days to keep your match rate up' ) }
					amount="2"
				/>
				<MoneyRow label={ __( 'Won this year' ) } amount="4" />
				<MoneyRow label={ __( 'Edit your preferences' ) } to={ href } onClick={ track } />
			</MoneyCard>
		);
	}

	return (
		<Card className="a4a-home-side">
			<div className="a4a-home-side__body">
				<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
					{ __( 'Get matched with clients' ) }
				</Text>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ copy.description }
				</Text>
				<div className="a4a-home-side__action">
					<Button variant="primary" href={ href } onClick={ track }>
						{ copy.action }
					</Button>
				</div>
			</div>
		</Card>
	);
}
