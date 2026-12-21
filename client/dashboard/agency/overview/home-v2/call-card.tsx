import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { useLocale } from '../../../app/locale';
import { Card } from '../../../components/card';
import { Text } from '../../../components/text';
import { formatDate } from '../../../utils/datetime';
import { TEAM } from '../../onboarding-tour/partner-team';
import CallDrawing from './call-drawing';

const DAY = 24 * 60 * 60 * 1000;

/** A sample call time for the prototype: some days from now (or ago), on the hour. */
export function getSampleCallTime( days: number, hour: number ) {
	const when = new Date( Date.now() + days * DAY );
	when.setHours( hour, 0, 0, 0 );
	return when;
}

/** A booked call: the day as a small calendar tile, beside the date and time. */
export function CallWhen( { when }: { when: Date } ) {
	const locale = useLocale();
	return (
		<div className="a4a-home-call__when">
			<span className="a4a-home-call__date" aria-hidden="true">
				<span>{ formatDate( when, locale, { month: 'short' } ) }</span>
				<span>{ formatDate( when, locale, { day: 'numeric' } ) }</span>
			</span>
			<span>
				<Text as="p" size={ 13 } lineHeight="20px" weight={ 500 }>
					{ formatDate( when, locale, { weekday: 'long', month: 'long', day: 'numeric' } ) }
				</Text>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ sprintf(
						/* translators: %s: a time, like 2:00 PM EST */
						__( '%s · 30 minutes · Google Meet' ),
						formatDate( when, locale, {
							hour: 'numeric',
							minute: '2-digit',
							timeZoneName: 'short',
						} )
					) }
				</Text>
			</span>
		</div>
	);
}

/** Overlapping photos of the people on a call: the whole partner team, or one host. */
export function Faces( { people = TEAM }: { people?: { name: string; avatar: string }[] } ) {
	return (
		<span className="a4a-home-call__faces">
			{ people.map( ( person ) => (
				<img key={ person.name } src={ person.avatar } alt="" />
			) ) }
		</span>
	);
}

/**
 * The free call with the partner team, as its own section: book it, it's booked, or it happened.
 *
 * Prototype: the API doesn't say yet whether a call is booked or held, who takes it, or what was
 * said, so the booked and held states use sample data from the prototype controls. Discovery
 * calls are opt-in and taken by Alchemy and the partner managers (Field Guide, A4A).
 */
export default function CallCard( {
	state,
	title: pitchTitle,
	pitch,
	agenda,
	bookedNote,
	heldNote,
	isCompact,
	onScheduleCall,
	isSchedulingCall,
	onItemClick,
}: {
	/** Half the row, beside another card: no drawing. */
	isCompact?: boolean;
	state: 'none' | 'booked' | 'done';
	/** The heading, when it isn't booked yet. */
	title?: string;
	/** What the call will help with, when it isn't booked yet. */
	pitch?: string;
	/** What the 30 minutes cover, in place of the drawing, when it isn't booked yet. */
	agenda?: string[];
	/** What to bring, once it's booked. */
	bookedNote?: string;
	/** Sample: what the host wrote after the call, and what was agreed. */
	heldNote?: { note: string; agreed: string[] };
	onScheduleCall: () => void;
	isSchedulingCall?: boolean;
	onItemClick?: ( id: string ) => void;
} ) {
	const locale = useLocale();
	// Sample: Kyle takes the call, five days out at 2 PM, or held two days ago.
	const host = TEAM.find( ( person ) => person.name.startsWith( 'Kyle' ) ) ?? TEAM[ 0 ];
	const hostFirstName = host.name.split( ' ' )[ 0 ];
	const when = getSampleCallTime( state === 'done' ? -2 : 5, 14 );
	const date = formatDate( when, locale, { weekday: 'long', month: 'long', day: 'numeric' } );
	// A Google Calendar event for the booked call, 30 minutes long.
	const toCalendarTime = ( value: Date ) =>
		value
			.toISOString()
			.replace( /[-:]/g, '' )
			.replace( /\.\d{3}/, '' );
	const calendarHref = `https://calendar.google.com/calendar/render?${ new URLSearchParams( {
		action: 'TEMPLATE',
		text: __( 'Call with the Automattic partner team' ),
		dates: `${ toCalendarTime( when ) }/${ toCalendarTime(
			new Date( when.getTime() + 30 * 60 * 1000 )
		) }`,
	} ) }`;
	const people = state === 'none' ? TEAM : [ host ];

	const book = ( id: string ) => {
		onItemClick?.( id );
		onScheduleCall();
	};

	let title;
	let subtitle: string | undefined;
	let body;
	let action;
	if ( state === 'booked' ) {
		title = sprintf(
			/* translators: %s: a person's first name */
			__( 'Your call with %s is booked' ),
			hostFirstName
		);
		body = (
			<>
				<CallWhen when={ when } />
				<Text as="p" size={ 13 } lineHeight="20px">
					{ bookedNote ??
						__(
							'Bring a client site or two you’d like to talk through. We’ll email you a reminder the day before.'
						) }
				</Text>
			</>
		);
		action = (
			<>
				<Button
					variant="primary"
					href={ calendarHref }
					target="_blank"
					rel="noopener noreferrer"
					onClick={ () => onItemClick?.( 'call-add-to-calendar' ) }
				>
					{ __( 'Add to calendar' ) }
				</Button>
				<Button
					variant="secondary"
					isBusy={ isSchedulingCall }
					onClick={ () => book( 'call-reschedule' ) }
				>
					{ __( 'Reschedule' ) }
				</Button>
			</>
		);
	} else if ( state === 'done' ) {
		title = sprintf(
			/* translators: %s: a person's first name */
			__( 'Your call with %s' ),
			hostFirstName
		);
		subtitle = date;
		// Sample: the note the partner manager writes after the call, in their own words.
		const held = heldNote ?? {
			note: __(
				'Thanks for walking me through your two client stores. Both already take around $1M a year, so WooPayments would earn you about $1,000 a year between them. The extensions they pay for can move to referrals at renewal too.'
			),
			agreed: [
				__( 'Connect both stores before Jan 11' ),
				__( 'Refer Subscriptions and Bookings at renewal' ),
			],
		};
		body = (
			<>
				<Text as="p" size={ 13 } lineHeight="20px">
					{ held.note }
				</Text>
				<div>
					<Text as="h4" size={ 13 } lineHeight="20px" weight={ 500 }>
						{ __( 'What we agreed' ) }
					</Text>
					<ul className="a4a-home-call__notes">
						{ held.agreed.map( ( item ) => (
							<li key={ item }>{ item }</li>
						) ) }
					</ul>
				</div>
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
		title = pitchTitle ?? __( 'Book your free call' );
		body = (
			<div className="a4a-home-call__pitch">
				<Text as="p" size={ 13 } lineHeight="20px">
					{ pitch ??
						__(
							'30 minutes with our partner team. Tell us about your agency, and we’ll help you plan your first referrals.'
						) }
				</Text>
				{ agenda && (
					<ul className="a4a-home-call__notes">
						{ agenda.map( ( item ) => (
							<li key={ item }>{ item }</li>
						) ) }
					</ul>
				) }
			</div>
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
		<Card className={ isCompact ? 'a4a-home-call is-compact' : 'a4a-home-call' }>
			<div className="a4a-home-call__body">
				<Faces people={ people } />
				<div className="a4a-home-call__text">
					<div>
						<Text as="h3" size={ 15 } lineHeight="20px" weight={ 500 }>
							{ title }
						</Text>
						{ subtitle && (
							<Text as="p" size={ 13 } lineHeight="20px" className="a4a-home-call__subtitle">
								{ subtitle }
							</Text>
						) }
					</div>
					{ body }
					<div className="a4a-home-call__action">{ action }</div>
				</div>
				{ state === 'none' && ! agenda && ! isCompact && (
					<CallDrawing className="a4a-home-call__drawing" />
				) }
			</div>
		</Card>
	);
}
