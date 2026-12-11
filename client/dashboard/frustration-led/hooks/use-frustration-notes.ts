import { __, sprintf } from '@wordpress/i18n';
import { useMemo } from 'react';
import { useFrustrationPrototype } from '../store';
import { getDeveloperTools, getFrustrations, getRungs, PROTOTYPE_PRICES } from '../tools';
import { isFrustrationPrototypeEnabled } from '../utils';

export const FRUSTRATION_NOTE_TYPE = 'frustration';

/**
 * One note for the bell that names the locked developer tools the person opened, in the new
 * design only. It is a plain local note, so it looks like any other and opens the Developer tools
 * page.
 */
export function useFrustrationNotes() {
	const { mode, opened, bellRead, slug, isFree } = useFrustrationPrototype();

	return useMemo( () => {
		if ( ! isFrustrationPrototypeEnabled() || mode !== 'after' || ! opened.length ) {
			return [];
		}
		const last = getFrustrations().find( ( item ) => item.id === opened[ opened.length - 1 ] );
		if ( ! last ) {
			return [];
		}
		const tools = getDeveloperTools().filter( ( tool ) => last.toolIds.includes( tool.id ) );
		const plan = getRungs( tools, isFree )[ 0 ]?.plan ?? 'business';
		const subject = sprintf(
			/* translators: 1: what the person looked into, 2: plan name, 3: price a month */
			__( '%1$s with %2$s: $%3$d a month, billed yearly.' ),
			last.worry,
			plan === 'business' ? __( 'Business' ) : __( 'Personal' ),
			PROTOTYPE_PRICES[ plan ]
		);
		return [
			{
				id: `frustration-${ opened[ opened.length - 1 ] }`,
				type: FRUSTRATION_NOTE_TYPE,
				read: bellRead ? 1 : 0,
				noticon: '',
				timestamp: new Date().toISOString(),
				icon: '',
				url: `/sites/${ slug }/fix/${ opened[ opened.length - 1 ] }`,
				subject: [ { text: subject, ranges: [] } ],
				body: [],
			},
		];
	}, [ mode, opened, bellRead, slug, isFree ] );
}

/** True while the note is unread, so the bell can light up. */
export function useIsFrustrationNoteUnread() {
	const notes = useFrustrationNotes();
	return notes.length > 0 && notes[ 0 ].read === 0;
}
