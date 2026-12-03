import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { PATTERNS, TEAM } from '../../onboarding-tour/partner-team';
import WelcomeVideo from '../../onboarding-tour/welcome-video';

export { PATTERNS, TEAM };

function getHeading( stage: 'pending' | 'approved', firstName?: string ) {
	if ( stage === 'approved' ) {
		return firstName
			? sprintf(
					/* translators: %s is the user's first name */
					__( 'You’re in, %s!' ),
					firstName
				)
			: __( 'You’re in!' );
	}
	return firstName
		? sprintf(
				/* translators: %s is the user's first name */
				__( 'Welcome, %s!' ),
				firstName
			)
		: __( 'Welcome!' );
}

/** Approved: short, since the card beside it lays out how to earn. */
function ApprovedLetter() {
	return (
		<>
			<Text as="p" size={ 13 } lineHeight="20px">
				{ __(
					'Your agency is approved, and agency pricing is on for everything you buy. Every client you bring us now earns you money.'
				) }
			</Text>
		</>
	);
}

/**
 * The welcome letter and a hello from the team, on the same A4A art as the signup form.
 * Under review it says what happens next and offers a call. Once approved it says how to start
 * earning, and stays until there are earnings to show in its place.
 */
export default function WelcomePanel( {
	art,
	stage,
	firstName,
	onScheduleCall,
	isSchedulingCall,
	onItemClick,
}: {
	/** One of the signup form's patterns, picked per visit by the row. */
	art: string;
	stage: 'pending' | 'approved';
	firstName?: string;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	return (
		<Card className="a4a-home-welcome">
			<div className="a4a-home-welcome__inner">
				<div className="a4a-home-welcome__text">
					<div className="a4a-home-welcome__heading">
						<h2>
							<span>{ getHeading( stage, firstName ) }</span>
						</h2>
					</div>
					{ stage === 'approved' ? (
						<ApprovedLetter />
					) : (
						<>
							<Text as="p" size={ 13 } lineHeight="20px">
								{ __(
									'Thanks for signing up. We’re doing a short review of your agency and its work. Most reviews take about a day. We’ll email you as soon as you’re approved.'
								) }
							</Text>
							<Text as="p" size={ 13 } lineHeight="20px">
								{ __(
									'Once you’re approved, you’ll be able to send referrals and get agency pricing.'
								) }
							</Text>
							<div className="a4a-home-welcome__actions">
								<Button
									variant="primary"
									isBusy={ isSchedulingCall }
									onClick={ () => {
										onItemClick?.( 'advisor-call' );
										onScheduleCall();
									} }
								>
									{ __( 'Book a free call' ) }
								</Button>
								<Text size={ 13 } lineHeight="20px" variant="muted">
									{ __( '30 minutes to plan how your agency grows' ) }
								</Text>
							</div>
						</>
					) }
				</div>
				<WelcomeVideo art={ art } team={ TEAM } onItemClick={ onItemClick } />
			</div>
		</Card>
	);
}
