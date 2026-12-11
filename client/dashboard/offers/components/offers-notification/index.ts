import { __ } from '@wordpress/i18n';
import { useEffect, useRef, useState } from 'react';
import { useAnalytics } from '../../../app/analytics';
import {
	FRUSTRATION_NOTE_TYPE,
	useFrustrationNotes,
} from '../../../frustration-led/hooks/use-frustration-notes';
import { frustrationActions, frustrationState } from '../../../frustration-led/store';
import { dashboardLink } from '../../../utils/link';
import { getIntlLocale } from '../../../utils/locale';
import { useFeaturedOffer } from '../../hooks/use-offer-status';
import { offersPrototypeActions, useOffersPrototype } from '../../store';
import {
	formatClaims,
	formatTimeLeft,
	getOfferHeadline,
	isOffersPrototypeEnabled,
} from '../../utils';
import type { Offer, OfferSite } from '../../types';

/**
 * Surface C, the new "offers" notification type.
 *
 * `isLit` is true until the notification has been seen, and `isShown` while it's listed at all.
 * The bell in `app/notifications` lights up on the first and the panel lists the offer on the
 * second, as an ordinary note under a new Offers tab.
 */
export function useOffersNotification() {
	const { surfaces, notificationSeen, notificationDismissed } = useOffersPrototype();
	const { isLive } = useFeaturedOffer();

	const isShown =
		isOffersPrototypeEnabled() && surfaces.notification && ! notificationDismissed && isLive;

	return { isShown, isLit: isShown && ! notificationSeen };
}

const OFFER_NOTE_TYPE = 'offer';

type LocalNotesModule = typeof import( '@automattic/notifications/src/app/local-notes' );
type Note = Parameters< LocalNotesModule[ 'setLocalNotes' ] >[ 0 ][ number ];

/** A round, branded avatar for the note, drawn inline so it needs no request. */
function getOfferIcon( offer: Offer ) {
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 72"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b2a7a"/><stop offset="1" stop-color="#3858e9"/></linearGradient></defs><circle cx="36" cy="36" r="36" fill="url(#g)"/><text x="36" y="43" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="800" font-size="${
		offer.discountLabel.length > 3 ? 20 : 26
	}" fill="#c8ff4d">${ offer.discountLabel }</text></svg>`;
	return `data:image/svg+xml;utf8,${ encodeURIComponent( svg ) }`;
}

function buildOfferNote(
	offer: Offer,
	site: OfferSite | undefined,
	timeLeft: string,
	isRead: boolean
): Note {
	return {
		id: `offer-${ offer.id }` as unknown as number,
		type: OFFER_NOTE_TYPE,
		read: isRead ? 1 : 0,
		noticon: '',
		timestamp: new Date().toISOString(),
		icon: getOfferIcon( offer ),
		url: '',
		subject: [
			{ text: getOfferHeadline( offer, site ), ranges: [] },
			{ text: timeLeft, ranges: [] },
		],
		body: [],
	} as unknown as Note;
}

/**
 * Keeps the offer in the notifications panel: an "Offers" tab with a count while there is
 * something new, and the offer itself as a note that looks like any other. Opening the note opens
 * the offer, and `onOpen` closes the panel behind it.
 */
export function useOffersNotificationSync( onOpen?: () => void ) {
	const { recordTracksEvent } = useAnalytics();
	const { notificationRead } = useOffersPrototype();
	const { isShown } = useOffersNotification();
	const { offer, time, site } = useFeaturedOffer();
	const locale = getIntlLocale();
	// Always-on offers say how many people claimed them; the rest say how long is left.
	const timeLeft = formatClaims( offer, locale ) ?? formatTimeLeft( time );
	const [ localNotes, setLocalNotes ] = useState< LocalNotesModule | null >( null );
	const frustrationNotes = useFrustrationNotes();

	const onOpenRef = useRef( onOpen );
	onOpenRef.current = onOpen;
	const isUnreadRef = useRef( false );
	isUnreadRef.current = isShown && ! notificationRead;

	// Add the Offers tab and say what opening an offer note does. Once, when the app code loads.
	useEffect( () => {
		if ( ! isOffersPrototypeEnabled() ) {
			return;
		}
		let unregister: ( () => void ) | undefined;
		let unregisterFrustration: ( () => void ) | undefined;
		let cancelled = false;
		Promise.all( [
			import( '@automattic/notifications/src/panel/templates/filters' ),
			import( '@automattic/notifications/src/app/local-notes' ),
		] ).then( ( [ filters, notes ] ) => {
			if ( cancelled ) {
				return;
			}
			filters.registerLocalFilter( {
				name: 'offers',
				index: 5,
				label: __( 'Offers' ),
				isLocal: true,
				emptyMessage: __( 'No offers right now.' ),
				emptyLinkMessage: __( 'See what’s available.' ),
				emptyLink: 'https://wordpress.com/plans/',
				query: null,
				filter: ( { type }: { type: string } ) => type === OFFER_NOTE_TYPE,
				useBadge: () => {
					const { notificationRead: isRead } = useOffersPrototype();
					const { isShown: isListed } = useOffersNotification();
					return isListed && ! isRead ? 1 : 0;
				},
			} );
			unregister = notes.registerLocalNoteOpenHandler( OFFER_NOTE_TYPE, () => {
				recordTracksEvent( 'calypso_dashboard_offers_notification_click' );
				offersPrototypeActions.markNotificationRead();
				offersPrototypeActions.openDialog( 'notification' );
				onOpenRef.current?.();
			} );
			unregisterFrustration = notes.registerLocalNoteOpenHandler( FRUSTRATION_NOTE_TYPE, () => {
				frustrationActions.markBellRead();
				onOpenRef.current?.();
				const { slug, opened } = frustrationState();
				window.location.assign(
					dashboardLink( `/sites/${ slug }/fix/${ opened[ opened.length - 1 ] }` )
				);
			} );
			setLocalNotes( notes );
		} );
		return () => {
			cancelled = true;
			unregister?.();
			unregisterFrustration?.();
		};
	}, [ recordTracksEvent ] );

	// Keep the note itself in step with the offer.
	useEffect( () => {
		localNotes?.setLocalNotes( [
			...( isShown ? [ buildOfferNote( offer, site, timeLeft, notificationRead ) ] : [] ),
			...( frustrationNotes as unknown as Note[] ),
		] );
	}, [ localNotes, isShown, offer, site, timeLeft, notificationRead, frustrationNotes ] );
}
