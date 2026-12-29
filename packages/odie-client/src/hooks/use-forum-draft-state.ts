import { useCallback, useId, useState, useSyncExternalStore } from 'react';
import type { ForumDraft } from '../types';

type ForumDraftState = ForumDraft & {
	/** The site whose address the user chose to share, kept if another one is selected later. */
	site: { id?: number | null; url: string } | null;
	isCollapsed: boolean;
	status: 'editing' | 'posting' | 'failed' | 'posted';
	topicUrl?: string;
	/** Whether the posted question needs a moderator's approval before it's public. */
	isAwaitingApproval?: boolean;
};

// Kept outside React, since the chat unmounts when the user visits another Help Center screen.
// Otherwise the bot's original text would come back, and a posted question could be posted again.
const states = new Map< string, ForumDraftState >();
const listeners = new Set< () => void >();

// The bot's draft is stored with its message, so it comes back when the page reloads. Only a
// posted question's title and link are saved: unposted edits may have private details.
const getStorageKey = ( id: string ) => `odie-posted-forum-draft-${ id }`;

const getPostedState = ( id: string ): Partial< ForumDraftState > | undefined => {
	try {
		const posted = JSON.parse( window.localStorage.getItem( getStorageKey( id ) ) ?? 'null' );
		return posted
			? {
					title: posted.title,
					topicUrl: posted.topicUrl,
					isAwaitingApproval: posted.isAwaitingApproval,
					status: 'posted',
				}
			: undefined;
	} catch {
		return undefined;
	}
};

const savePostedState = (
	id: string,
	{ title, topicUrl, isAwaitingApproval }: ForumDraftState
) => {
	try {
		window.localStorage.setItem(
			getStorageKey( id ),
			JSON.stringify( { title, topicUrl, isAwaitingApproval } )
		);
	} catch {
		// Without storage, the draft shows again after a reload.
	}
};

const subscribe = ( listener: () => void ) => {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
};

/**
 * What the user did with a forum draft. It lasts until the page reloads, except that a posted draft
 * stays posted in this browser.
 * @param draft - The draft as the bot sent it.
 * @param messageId - The bot message's ID. Without one, the state is lost on unmount.
 * @param isMock - Whether the draft is mocked. Then nothing is saved, so the demo can be repeated.
 * @returns The state, and a function to update part of it.
 */
export const useForumDraftState = (
	draft: ForumDraft,
	messageId?: string | number,
	isMock = false
) => {
	const fallbackId = useId();
	const id = String( messageId ?? fallbackId );
	const isSaved = messageId !== undefined && ! isMock;
	const [ initialState ] = useState< ForumDraftState >( () => ( {
		...draft,
		site: null,
		isCollapsed: false,
		status: 'editing',
		...( isSaved && getPostedState( id ) ),
	} ) );
	const state = useSyncExternalStore( subscribe, () => states.get( id ) ) ?? initialState;

	const updateState = useCallback(
		( update: Partial< ForumDraftState > ) => {
			const newState = { ...( states.get( id ) ?? initialState ), ...update };
			states.set( id, newState );
			if ( isSaved && update.status === 'posted' ) {
				savePostedState( id, newState );
			}
			listeners.forEach( ( listener ) => listener() );
		},
		[ id, initialState, isSaved ]
	);

	return [ state, updateState ] as const;
};
