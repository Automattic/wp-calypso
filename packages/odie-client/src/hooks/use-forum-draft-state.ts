import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react';
import type { ForumDraft } from '../types';

type ForumDraftState = ForumDraft & {
	/** The site selected when the draft first showed, kept if another one is selected later. */
	site?: { id?: number | null; url: string };
	/** Whether the user chose to show the site in the post. */
	isSitePublic: boolean;
	isCollapsed: boolean;
	/** `unconfirmed` is when posting started, but the page doesn't know how it ended. */
	status: 'editing' | 'posting' | 'failed' | 'unconfirmed' | 'posted';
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

const getSavedState = ( id: string ): Partial< ForumDraftState > | undefined => {
	try {
		const saved = JSON.parse( window.localStorage.getItem( getStorageKey( id ) ) ?? 'null' );
		if ( saved?.status === 'posted' ) {
			const { status, title, topicUrl, isAwaitingApproval } = saved;
			return { status, title, topicUrl, isAwaitingApproval };
		}
		return saved?.status === 'posting' ? { status: 'unconfirmed' } : undefined;
	} catch {
		return undefined;
	}
};

const saveState = (
	id: string,
	{ status, title, topicUrl, isAwaitingApproval }: ForumDraftState
) => {
	try {
		if ( status === 'posted' ) {
			window.localStorage.setItem(
				getStorageKey( id ),
				JSON.stringify( { status, title, topicUrl, isAwaitingApproval } )
			);
		} else if ( status === 'posting' ) {
			window.localStorage.setItem( getStorageKey( id ), JSON.stringify( { status } ) );
		} else {
			window.localStorage.removeItem( getStorageKey( id ) );
		}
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
 * stays posted on this origin.
 * @param draft - The draft as the bot sent it.
 * @param messageId - The bot message's ID. Without one, the state is lost on unmount.
 * @returns The state, a function to update part of it, and a function that applies what another tab
 * saved and returns whether that changed the state.
 */
export const useForumDraftState = ( draft: ForumDraft, messageId?: string | number ) => {
	const fallbackId = useId();
	const id = String( messageId ?? fallbackId );
	const isSaved = messageId !== undefined;
	const [ initialState ] = useState< ForumDraftState >( () => ( {
		...draft,
		isSitePublic: false,
		isCollapsed: false,
		status: 'editing',
		...( isSaved && getSavedState( id ) ),
	} ) );
	const state = useSyncExternalStore( subscribe, () => states.get( id ) ) ?? initialState;

	const setState = useCallback(
		( update: Partial< ForumDraftState > ) => {
			const newState = { ...( states.get( id ) ?? initialState ), ...update };
			states.set( id, newState );
			listeners.forEach( ( listener ) => listener() );
			return newState;
		},
		[ id, initialState ]
	);

	const updateState = useCallback(
		( update: Partial< ForumDraftState > ) => {
			const newState = setState( update );
			if ( isSaved && update.status ) {
				saveState( id, newState );
			}
		},
		[ id, isSaved, setState ]
	);

	const applySavedState = useCallback( () => {
		const saved = isSaved ? getSavedState( id ) : undefined;
		const { status } = states.get( id ) ?? initialState;
		if ( ! saved || saved.status === status ) {
			return false;
		}
		setState( saved );
		return true;
	}, [ id, initialState, isSaved, setState ] );

	useEffect( () => {
		const onStorage = ( { key }: StorageEvent ) => {
			// While another tab is posting, there's nothing to show yet.
			if ( key === getStorageKey( id ) && getSavedState( id )?.status === 'posted' ) {
				applySavedState();
			}
		};
		window.addEventListener( 'storage', onStorage );
		return () => window.removeEventListener( 'storage', onStorage );
	}, [ id, applySavedState ] );

	return [ state, updateState, applySavedState ] as const;
};
