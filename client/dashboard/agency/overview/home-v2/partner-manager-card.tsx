import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../app/locale';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { formatDate } from '../../../utils/datetime';
import { CallWhen, Faces, getSampleCallTime } from './call-card';
import type { AgencyPartnerManager } from '@automattic/api-core';

/** Two letters for a name with no photo: `Jamie Lee` is `JL`. */
const getInitials = ( name: string ) =>
	name
		.split( /\s+/ )
		.filter( Boolean )
		.slice( 0, 2 )
		.map( ( part ) => part[ 0 ].toUpperCase() )
		.join( '' );

/**
 * Pro and up: the agency's named partner manager, in the free call's style. Book a check-in,
 * it's booked, or what came of the last one.
 *
 * Prototype: the API doesn't say whether a check-in is booked or held, or what was said, so
 * those states use sample data from the prototype controls, like the free call's.
 */
export default function PartnerManagerCard( {
	partnerManager,
	state,
	isPremier,
	isVipPro,
	contactHref,
	onScheduleCall,
	isSchedulingCall,
	onItemClick,
}: {
	partnerManager?: AgencyPartnerManager | null;
	state: 'none' | 'booked' | 'done';
	/** Premier partners also plan their Marketing Development Funds here. */
	isPremier?: boolean;
	/** VIP Pro and up earn 15% on WordPress VIP referrals, every other tier 10%. */
	isVipPro?: boolean;
	/** Where "Message" goes: the API doesn't send the manager's email yet. */
	contactHref: string;
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const locale = useLocale();
	const name = partnerManager?.name;
	const firstName = name?.split( ' ' )[ 0 ];

	const book = ( id: string ) => {
		onItemClick?.( id );
		onScheduleCall();
	};
	const message = (
		<Button
			variant="link"
			href={ contactHref }
			onClick={ () => onItemClick?.( 'partner-manager-message' ) }
		>
			{ firstName
				? sprintf(
						/* translators: %s: a person's first name */
						__( 'Message %s' ),
						firstName
					)
				: __( 'Message us' ) }
		</Button>
	);

	let body;
	let action;
	if ( state === 'booked' ) {
		body = (
			<>
				<CallWhen when={ getSampleCallTime( 6, 11 ) } />
				<Text as="p" size={ 13 } lineHeight="20px">
					{ firstName
						? sprintf(
								/* translators: %s: a person's first name */
								__( '%s will bring your numbers for the year. Bring the deals you’re working on.' ),
								firstName
							)
						: __( 'We’ll bring your numbers for the year. Bring the deals you’re working on.' ) }
				</Text>
			</>
		);
		action = (
			<Button
				variant="secondary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'partner-manager-reschedule' ) }
			>
				{ __( 'Reschedule' ) }
			</Button>
		);
	} else if ( state === 'done' ) {
		// Sample: what the partner manager wrote after the last check-in.
		body = (
			<>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ sprintf(
						/* translators: %s: a date, like November 17 */
						__( 'Last check-in, %s' ),
						formatDate( getSampleCallTime( -24, 11 ), locale, { month: 'long', day: 'numeric' } )
					) }
				</Text>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ isVipPro
						? __(
								'Two of your clients have outgrown their hosting. Moving them to WordPress VIP would earn you a 15% referral commission.'
							)
						: __(
								'Two of your clients have outgrown their hosting. Moving them to WordPress VIP would earn you 10% of their first year.'
							) }
				</Text>
				<ul className="a4a-home-call__notes">
					<li>{ __( 'Intro both clients to VIP by Dec 31' ) }</li>
					<li>{ __( 'Move the Bookings renewals to referrals' ) }</li>
				</ul>
			</>
		);
		action = (
			<Button
				variant="primary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'partner-manager-again' ) }
			>
				{ __( 'Book your next check-in' ) }
			</Button>
		);
	} else {
		body = (
			<>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ __(
						'Book a check-in each quarter. Bring your pipeline, and we’ll help you plan the next one.'
					) }
				</Text>
				<ul className="a4a-home-call__notes">
					<li>{ __( 'Price and pitch a large client deal' ) }</li>
					<li>
						{ isVipPro
							? __( 'Refer clients to WordPress VIP for 15%' )
							: __( 'Refer enterprise clients to WordPress VIP' ) }
					</li>
					<li>
						{ isPremier
							? __( 'Spend your Marketing Development Funds on a campaign' )
							: __( 'Plan what it takes to reach the next tier' ) }
					</li>
				</ul>
			</>
		);
		action = (
			<Button
				variant="primary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'partner-manager' ) }
			>
				{ __( 'Book a check-in' ) }
			</Button>
		);
	}

	let portrait = <Faces />; // No one named yet: the partner team, as on the free call.
	if ( partnerManager?.avatar_url ) {
		portrait = <img className="a4a-home-side__avatar" src={ partnerManager.avatar_url } alt="" />;
	} else if ( name ) {
		portrait = (
			<span className="a4a-home-side__avatar" aria-hidden="true">
				{ getInitials( name ) }
			</span>
		);
	}

	return (
		<Card className="a4a-home-side">
			<div className="a4a-home-side__body">
				<div className="a4a-home-side__person">
					{ portrait }
					<span>
						<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
							{ firstName
								? sprintf(
										/* translators: %s: a person's first name */
										__( '%s, your partner manager' ),
										firstName
									)
								: __( 'Your partner team' ) }
						</Text>
						<Text as="p" size={ 13 } lineHeight="20px">
							{ name
								? __( 'Your one contact for anything bigger than the dashboard.' )
								: __( 'Your contacts for anything bigger than the dashboard.' ) }
						</Text>
					</span>
				</div>
				{ body }
				<div className="a4a-home-side__actions">
					{ action }
					{ message }
				</div>
			</div>
		</Card>
	);
}
