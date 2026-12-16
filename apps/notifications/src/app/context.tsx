import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, useContext, useMemo, useState, type RefObject } from 'react';
import { recordTracksEvent } from '../panel/helpers/stats';
import { queryClient } from './query-client';
import type { Client, FilterName } from './types';

export type FullView = {
	filterName: FilterName;
	noteId?: string;
};

export type NotificationFeatures = {
	viewSettings?: boolean;
	markAsUnread?: boolean;
	markAllAsRead?: boolean;
	fullView?: boolean;
	/** Shows more comment actions as buttons when the host has room. */
	expandedActions?: boolean;
	/** Enables the panel's tab and note navigation shortcuts. */
	navigationShortcuts?: boolean;
};

const DEFAULT_FEATURES = {
	viewSettings: false,
	markAsUnread: false,
	markAllAsRead: false,
	fullView: false,
	expandedActions: false,
	navigationShortcuts: true,
};

export type AppContextData = {
	keyboardShortcutsEnabled: boolean;
	setKeyboardShortcutsEnabled: ( enabled: boolean ) => void;
	client: Client | null;
	locale: string;
	features: Required< NotificationFeatures >;
	/** Limits note shortcuts to the host's element while no panel is mounted. */
	shortcutScope?: RefObject< HTMLElement | null >;
	onOpenFullView?: ( view: FullView ) => void;
};

const AppContext = createContext< AppContextData >( {
	keyboardShortcutsEnabled: true,
	setKeyboardShortcutsEnabled: () => {},
	client: null,
	locale: 'en',
	features: DEFAULT_FEATURES,
} );

export const AppProvider = ( {
	client,
	locale,
	features = DEFAULT_FEATURES,
	shortcutScope,
	onOpenFullView,
	children,
}: {
	client: Client | null;
	locale: string;
	features?: NotificationFeatures;
	shortcutScope?: RefObject< HTMLElement | null >;
	onOpenFullView?: ( view: FullView ) => void;
	children: React.ReactNode;
} ) => {
	const [ keyboardShortcutsEnabled, setKeyboardShortcutsEnabled ] = useState( true );
	const value = useMemo(
		() => ( {
			keyboardShortcutsEnabled,
			setKeyboardShortcutsEnabled,
			client,
			locale,
			features: { ...DEFAULT_FEATURES, ...features },
			shortcutScope,
			onOpenFullView,
		} ),
		[ keyboardShortcutsEnabled, client, locale, features, shortcutScope, onOpenFullView ]
	);

	return (
		<QueryClientProvider client={ queryClient }>
			<AppContext.Provider value={ value }>{ children }</AppContext.Provider>
		</QueryClientProvider>
	);
};

export const useAppContext = () => useContext( AppContext );

/**
 * Whether the note inside is open. A note that has closed stays on screen while it slides out of
 * the panel, but its shortcuts must stop at once: the list's shortcuts use the same keys.
 */
export const NoteOpenContext = createContext( true );

/**
 * Returns a function that opens the host's full view on the given tab and note, or nothing when the host has no full view.
 */
export const useOpenFullView = ( { filterName, noteId }: FullView ) => {
	const { features, onOpenFullView } = useAppContext();

	if ( ! features.fullView || ! onOpenFullView ) {
		return undefined;
	}

	return () => {
		recordTracksEvent( 'calypso_notification_full_view_click', {
			tab: filterName,
			is_note_open: !! noteId,
		} );
		onOpenFullView( { filterName, noteId } );
	};
};
