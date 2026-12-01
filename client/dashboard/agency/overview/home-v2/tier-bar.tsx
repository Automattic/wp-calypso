import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Badge, Link, Progress } from '@wordpress/ui';
import { Card, CardBody } from '../../../components/card';
import { Text } from '../../../components/text';
import getCurrentAgencyTier from '../../tiers/get-current-agency-tier';
import { getInfluencedRevenueProgress } from '../../tiers/influenced-revenue';
import { PROGRAM_INCENTIVES_URL } from '../constants';
import type { AgencyTierType, RecordTracksEvent } from '../../tiers/types';

interface TierBarProps {
	stage: 'pending' | 'rejected' | 'approved';
	tierId?: AgencyTierType;
	influencedRevenue: number;
	/** A URL, or a callback that opens the contact form; offered to rejected agencies. */
	contactSupport?: string | ( () => void );
	recordTracksEvent?: RecordTracksEvent;
}

/**
 * One row across the top of Home: where the agency stands in the program and what
 * the next tier takes. Accounts under review or rejected get their status instead.
 */
export default function TierBar( {
	stage,
	tierId,
	influencedRevenue,
	contactSupport,
	recordTracksEvent,
}: TierBarProps ) {
	const tier = getCurrentAgencyTier( tierId );
	const progress =
		stage === 'approved' && tier ? getInfluencedRevenueProgress( tier, influencedRevenue ) : null;

	let badge = <Badge intent="informational">{ tier?.name ?? '' }</Badge>;
	let caption = progress ? `${ progress.headline } · ${ progress.caption }` : '';
	if ( stage === 'pending' ) {
		badge = <Badge intent="informational">{ __( 'In review' ) }</Badge>;
		caption = __( 'Most are approved within one business day.' );
	} else if ( stage === 'rejected' ) {
		badge = <Badge intent="high">{ __( 'Not approved' ) }</Badge>;
		caption = __(
			'We have not approved your application for the Automattic for Agencies program.'
		);
	}

	return (
		<Card className="a4a-home-tier-bar">
			<CardBody>
				<HStack spacing={ 4 } justify="flex-start" wrap className="a4a-home-tier-bar__row">
					{ badge }
					{ progress && (
						<Progress.Root
							className="a4a-home-tier-bar__progress"
							value={ progress.value }
							aria-label={ progress.label }
						>
							<Progress.Track>
								<Progress.Indicator color="color-mix( in srgb, var( --wp-admin-theme-color ) 90%, transparent )" />
							</Progress.Track>
						</Progress.Root>
					) }
					<Text size={ 13 } lineHeight="20px" className="a4a-home-tier-bar__caption">
						{ caption }
					</Text>
					{ stage === 'rejected' && contactSupport && (
						<Button
							variant="link"
							className="a4a-home-tier-bar__end"
							href={ typeof contactSupport === 'string' ? contactSupport : undefined }
							onClick={ typeof contactSupport === 'function' ? contactSupport : undefined }
						>
							{ __( 'Contact support' ) }
						</Button>
					) }
					{ stage !== 'rejected' && (
						<Link
							href={ PROGRAM_INCENTIVES_URL }
							openInNewTab
							onClick={ () => recordTracksEvent?.( 'calypso_a4a_home_v2_how_tiers_work_click' ) }
						>
							{ __( 'How tiers work' ) }
						</Link>
					) }
				</HStack>
			</CardBody>
		</Card>
	);
}
