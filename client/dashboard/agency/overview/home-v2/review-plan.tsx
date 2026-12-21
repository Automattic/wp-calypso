import { __ } from '@wordpress/i18n';
import {
	backup,
	cloud,
	code,
	currencyDollar,
	Icon,
	institution,
	people,
	repeat,
	store,
	tag,
	trendingUp,
} from '@wordpress/icons';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import CallCard from './call-card';
import { SetupSection } from './setup-card';
import { AiCard, ConnectSitesCard, DirectoryProfileCard, MarketplaceCard } from './setup-cards';
import { getApprovalItems, getCallCopy, getReviewAnswer, getWaitOrder } from './tailoring';
import type { ApprovalIcon, WaitCardId } from './tailoring';
import type { SignupAnswers } from '../../signup-answers';
import type { RecordTracksEvent } from '../../tiers/types';

const APPROVAL_ICONS: Record< ApprovalIcon, JSX.Element > = {
	people,
	dollar: currencyDollar,
	tag,
	institution,
	store,
	repeat,
	cloud,
	code,
	'trending-up': trendingUp,
	backup,
};

/**
 * Home while the agency is in review. The free call sits beside what approval opens, both
 * written for the agency's top goal at signup, and under them the things that already work
 * while it waits. Approval cards are drawn unfilled, with a dashed edge: not open yet.
 */
export default function ReviewPlan( {
	answers,
	callState,
	links,
	isProfileInReview,
	onScheduleCall,
	isSchedulingCall,
	onOpenTour,
	onItemClick,
	recordTracksEvent,
}: {
	answers: SignupAnswers;
	callState: 'none' | 'booked' | 'done';
	links: { marketplace: string; partnerDirectory: string; ai: string };
	isProfileInReview?: boolean;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onOpenTour?: () => void;
	onItemClick?: ( id: string ) => void;
	recordTracksEvent?: RecordTracksEvent;
} ) {
	const call = getCallCopy( answers );
	const answer = getReviewAnswer( answers );
	const cards: Record< WaitCardId, JSX.Element > = {
		sites: (
			<ConnectSitesCard key="sites" isStores={ answer === 'stores' } onItemClick={ onItemClick } />
		),
		marketplace: (
			<MarketplaceCard
				key="marketplace"
				isRecurring={ answer === 'recurring' }
				isStores={ answer === 'stores' }
				marketplaceHref={ links.marketplace }
				onItemClick={ onItemClick }
			/>
		),
		profile: (
			<DirectoryProfileCard
				key="profile"
				isInReview={ isProfileInReview }
				href={ links.partnerDirectory }
				onItemClick={ onItemClick }
			/>
		),
		ai: (
			<AiCard
				key="ai"
				aiHref={ links.ai }
				onItemClick={ onItemClick }
				recordTracksEvent={ recordTracksEvent }
			/>
		),
	};
	return (
		<div className="a4a-home-review">
			<div className="a4a-home-review__row">
				<CallCard
					state={ callState }
					title={ call.title }
					pitch={ call.pitch }
					agenda={ call.points }
					onScheduleCall={ onScheduleCall }
					isSchedulingCall={ isSchedulingCall }
					onItemClick={ onItemClick }
				/>
				<section className="a4a-home-review__next">
					<SectionHeader level={ 3 } title={ __( 'Once you’re approved' ) } />
					<ul className="a4a-home-review__grid">
						{ getApprovalItems( answers ).map( ( item ) => (
							<li key={ item.id } className="a4a-home-review__card">
								<span className="a4a-home-review__badge">
									<Icon icon={ APPROVAL_ICONS[ item.icon ] } size={ 24 } />
								</span>
								<Text as="h4" size={ 15 } weight={ 500 } lineHeight="20px">
									{ item.title }
								</Text>
								<Text as="p" size={ 13 } lineHeight="20px">
									{ item.description }
								</Text>
								<Text as="p" size={ 12 } lineHeight="16px">
									{ item.note }
								</Text>
							</li>
						) ) }
					</ul>
				</section>
			</div>
			<SetupSection
				title={ __( 'While you wait' ) }
				count={ 4 }
				onOpenTour={ onOpenTour }
				onItemClick={ onItemClick }
			>
				{ getWaitOrder( answer ).map( ( id ) => cards[ id ] ) }
			</SetupSection>
		</div>
	);
}
