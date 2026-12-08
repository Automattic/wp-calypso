import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../app/locale';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { formatDate } from '../../../utils/datetime';
import PreviewDrawing from './preview-drawings';
import { TEAM } from './welcome-panel';

const DAY = 24 * 60 * 60 * 1000;

/**
 * The free call with the partner team, as its own section: book it, it's booked, or it happened.
 *
 * Prototype: the API doesn't say yet whether a call is booked or held, who takes it, or what was
 * said, so the booked and held states use sample data from the prototype controls. Discovery
 * calls are opt-in and taken by Alchemy and the partner managers (Field Guide, A4A).
 */
export default function CallCard( {
	state,
	onScheduleCall,
	isSchedulingCall,
	onItemClick,
}: {
	state: 'none' | 'booked' | 'done';
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const locale = useLocale();
	// Sample: Kyle takes the call, five days out at 2 PM, or held two days ago.
	const host = TEAM.find( ( person ) => person.name.startsWith( 'Kyle' ) ) ?? TEAM[ 0 ];
	const hostFirstName = host.name.split( ' ' )[ 0 ];
	const when = new Date( Date.now() + ( state === 'done' ? -2 : 5 ) * DAY );
	when.setHours( 14, 0, 0, 0 );
	const date = formatDate( when, locale, { weekday: 'long', month: 'long', day: 'numeric' } );
	const time = formatDate( when, locale, { hour: 'numeric', minute: '2-digit' } );
	const people = state === 'none' ? TEAM : [ host ];

	const book = ( id: string ) => {
		onItemClick?.( id );
		onScheduleCall();
	};

	let title;
	let body;
	let action;
	if ( state === 'booked' ) {
		title = __( 'Your call is booked' );
		body = (
			<Text as="p" size={ 13 } lineHeight="20px">
				{ sprintf(
					/* translators: 1: a date, 2: a time, 3: a person's full name */
					__( '%1$s at %2$s, with %3$s. We’ll email you a reminder the day before.' ),
					date,
					time,
					host.name
				) }
			</Text>
		);
		action = (
			<Button
				variant="secondary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'call-reschedule' ) }
			>
				{ __( 'Reschedule' ) }
			</Button>
		);
	} else if ( state === 'done' ) {
		title = sprintf(
			/* translators: 1: a person's first name, 2: a date */
			__( 'Your call with %1$s, %2$s' ),
			hostFirstName,
			date
		);
		body = (
			<>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ __( 'What you talked about:' ) }
				</Text>
				<ul className="a4a-home-call__notes">
					<li>{ __( 'Moving three client sites to Automattic hosting' ) }</li>
					<li>{ __( 'Setting up WooPayments on your two client stores' ) }</li>
					<li>{ __( 'Getting to Agency Partner by spring' ) }</li>
				</ul>
			</>
		);
		action = (
			<Button
				variant="secondary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'call-again' ) }
			>
				{ __( 'Book another call' ) }
			</Button>
		);
	} else {
		title = __( 'Book your free call' );
		body = (
			<Text as="p" size={ 13 } lineHeight="20px">
				{ __(
					'30 minutes with our partner team. Tell us about your agency, and we’ll help you plan your first referrals.'
				) }
			</Text>
		);
		action = (
			<Button
				variant="primary"
				isBusy={ isSchedulingCall }
				onClick={ () => book( 'advisor-call' ) }
			>
				{ __( 'Book a free call' ) }
			</Button>
		);
	}

	return (
		<Card className="a4a-home-call">
			<div className="a4a-home-call__body">
				<span className="a4a-home-call__faces">
					{ people.map( ( person ) => (
						<img key={ person.name } src={ person.avatar } alt="" />
					) ) }
				</span>
				<div className="a4a-home-call__text">
					<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
						{ title }
					</Text>
					{ body }
					<div className="a4a-home-call__action">{ action }</div>
				</div>
				{ state === 'none' && <PreviewDrawing id="call" className="a4a-home-call__drawing" /> }
			</div>
		</Card>
	);
}
