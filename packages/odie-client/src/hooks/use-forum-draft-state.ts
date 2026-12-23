import { useCallback, useId, useState, useSyncExternalStore } from 'react';
import type { ForumDraft } from '../types';

type ForumDraftState = ForumDraft & {
	/** The site whose address the user chose to share, kept if another one is selected later. */
	site: { id?: number | null; url: string } | null;
	isCollapsed: boolean;
	status: 'editing' | 'posting' | 'failed' | 'posted';
	topicUrl?: string;
};

// Kept outside React, since the chat unmounts when the user visits another Help Center screen.
// Otherwise the bot's original text would come back, and a posted question could be posted again.
const states = new Map< string, ForumDraftState >();
const listeners = new Set< () => void >();

const subscribe = ( listener: () => void ) => {
	listeners.add( listener );
	return () => {
		listeners.delete( listener );
	};
};

/**
 * What the user did with a forum draft. It lasts until the page reloads.
 * @param draft - The draft as the bot sent it.
 * @param messageId - The bot message's ID. Without one, the state is lost on unmount.
 * @returns The state, and a function to update part of it.
 */
export const useForumDraftState = ( draft: ForumDraft, messageId?: string | number ) => {
	const fallbackId = useId();
	const id = String( messageId ?? fallbackId );
	const [ initialState ] = useState< ForumDraftState >( {
		...draft,
		site: null,
		isCollapsed: false,
		status: 'editing',
	} );
	const state = useSyncExternalStore( subscribe, () => states.get( id ) ) ?? initialState;

	const updateState = useCallback(
		( update: Partial< ForumDraftState > ) => {
			states.set( id, { ...( states.get( id ) ?? initialState ), ...update } );
			listeners.forEach( ( listener ) => listener() );
		},
		[ id, initialState ]
	);

	return [ state, updateState ] as const;
};
