import { __experimentalHStack as HStack } from '@wordpress/components';
import { useConstrainedTabbing } from '@wordpress/compose';
import clsx from 'clsx';
import { useCallback, useEffect, useState, type MouseEvent, type TransitionEvent } from 'react';
import repliesCache from '../panel/comment-replies-cache';
import { isTyping, modifierKeyIsActive } from '../panel/helpers/input';
import { logError } from '../panel/helpers/log-error';
import { interceptLinks } from '../panel/utils/link-interceptor';
import { getClient, initClient, showNotes } from './client';
import {
	useAppContext,
	AppProvider,
	NoteOpenContext,
	type FullView,
	type NotificationFeatures,
} from './context';
import ErrorBoundary from './error-boundary';
import { emit, listen } from './events';
import Note from './note';
import { useNoteNavigation } from './note/hooks';
import NotePanel from './note-panel';
import { markPanelMounted } from './panel-mounted';
import { useTracksSurface, type TracksSurface } from './use-tracks-surface';
import type { FilterName } from './types';

import './style.scss';

repliesCache.cleanup();

/**
 * Force a manual refresh of the notes data
 */
export const refreshNotes = () => getClient()?.refreshNotes();

const NotificationContent = ( {
	isDismissible,
	constrainTabbing,
}: {
	isDismissible: boolean;
	constrainTabbing: boolean;
} ) => {
	const { keyboardShortcutsEnabled } = useAppContext();
	useEffect( () => {
		const stopEvent = ( event: KeyboardEvent ) => {
			event.stopPropagation();
			event.preventDefault();
		};

		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( ! keyboardShortcutsEnabled ) {
				return;
			}
			if ( modifierKeyIsActive( event ) || isTyping( event ) ) {
				return;
			}
			switch ( event.key ) {
				case 'n':
					stopEvent( event );
					emit( { type: 'CLOSE_PANEL' } );
					break;
				case 'i':
					stopEvent( event );
					emit( { type: 'TOGGLE_SHORTCUTS_POPOVER' } );
					break;
			}
		};

		window.addEventListener( 'keydown', handleKeyDown, false );
		return () => {
			window.removeEventListener( 'keydown', handleKeyDown, false );
		};
	}, [ keyboardShortcutsEnabled ] );

	const [ filterName, setFilterName ] = useState< FilterName >( 'all' );
	const [ selectedNoteId, setSelectedNoteId ] = useState< string | undefined >( undefined );
	const isDetailOpen = selectedNoteId !== undefined;

	const changeFilter = useCallback( ( name: FilterName ) => {
		setFilterName( name );
		// Clear the selection — a note from the previous filter would
		// otherwise stay rendered in the detail pane while the list
		// switches to the new filter's notes.
		setSelectedNoteId( undefined );
	}, [] );

	// Hold the last selected note id so it keeps rendering through the
	// slide-out animation, then clear it on transitionend.
	const [ exitingNoteId, setExitingNoteId ] = useState< string | undefined >( undefined );
	useEffect( () => {
		if ( selectedNoteId !== undefined ) {
			setExitingNoteId( selectedNoteId );
		}
	}, [ selectedNoteId ] );
	const displayedNoteId = selectedNoteId ?? exitingNoteId;

	const handleDetailPaneTransitionEnd = ( event: TransitionEvent< HTMLDivElement > ) => {
		if ( event.target !== event.currentTarget ) {
			return;
		}
		if ( event.propertyName !== 'transform' ) {
			return;
		}
		if ( ! isDetailOpen ) {
			setExitingNoteId( undefined );
		}
	};

	const ignoreClick = ( event: MouseEvent< HTMLDivElement > ) => {
		event.preventDefault();
		event.stopPropagation();
	};

	const noteNavigation = useNoteNavigation( { filterName, selectedNoteId, setSelectedNoteId } );
	const constrainedTabbingRef = useConstrainedTabbing();

	return (
		<HStack
			ref={ constrainTabbing ? constrainedTabbingRef : undefined }
			className="wpnc-app"
			spacing={ 0 }
			alignment="stretch"
			onClick={ ( event: MouseEvent< HTMLDivElement > ) => interceptLinks( event )( emit ) }
		>
			<div
				className={ clsx( 'wpnc-app__detail-pane', { 'is-open': isDetailOpen } ) }
				onTransitionEnd={ handleDetailPaneTransitionEnd }
				// A closed note keeps the focus while it slides out (see `inert` below), so a click
				// on it, or Enter on one of its buttons, could still act on it.
				onClickCapture={ isDetailOpen ? undefined : ignoreClick }
				// Keep the pane interactive through the exit transition: it's
				// still on-screen sliding out and `displayedNoteId` is still
				// set. Flipping `inert` synchronously on `isDetailOpen` (the
				// "should be open" intent) instead of `displayedNoteId` (what's
				// actually showing) drops focus from the Back button mid-render
				// and trips the host popover's focus-outside close on mobile.
				// @ts-expect-error React 18 types don't include `inert`.
				inert={ displayedNoteId === undefined ? '' : undefined }
			>
				<ErrorBoundary>
					<NoteOpenContext.Provider value={ isDetailOpen }>
						<Note
							isDismissible={ isDismissible }
							noteId={ displayedNoteId }
							setSelectedNoteId={ setSelectedNoteId }
							noteNavigation={ noteNavigation }
						/>
					</NoteOpenContext.Provider>
				</ErrorBoundary>
			</div>
			<div className="wpnc-app__list-pane">
				<NotePanel
					isDismissible={ isDismissible }
					filterName={ filterName }
					setFilterName={ changeFilter }
					selectedNoteId={ selectedNoteId }
					setSelectedNoteId={ setSelectedNoteId }
				/>
			</div>
		</HStack>
	);
};

const NotificationApp = ( {
	locale = 'en',
	isDismissible = false,
	constrainTabbing = false,
	features = {},
	onOpenFullView,
	tracksSurface,
	actionHandlers = {},
	wpcom,
}: {
	locale?: string;
	isDismissible?: boolean;
	constrainTabbing?: boolean;
	features?: NotificationFeatures;
	onOpenFullView?: ( view: FullView ) => void;
	/** Where the host shows the panel, added to the Tracks events the panel records. */
	tracksSurface?: TracksSurface;
	actionHandlers?: any;
	wpcom: any;
} ) => {
	const [ readyProvider, setReadyProvider ] = useState< unknown >( null );
	const isReady = readyProvider === wpcom;

	useTracksSurface( tracksSurface );

	useEffect( () => {
		initClient( wpcom, { includeNoteContext: features.viewSettings } );
		setReadyProvider( () => wpcom );

		return showNotes();
	}, [ wpcom, features.viewSettings ] );

	useEffect( () => {
		getClient()?.setLocale( locale );
	}, [ wpcom, locale ] );

	useEffect( () => listen( actionHandlers ), [ actionHandlers ] );

	useEffect( markPanelMounted, [] );

	useEffect( () => {
		const handleError = ( event: ErrorEvent ) => {
			logError( event.error ?? event.message );
		};
		const handleRejection = ( event: PromiseRejectionEvent ) => {
			logError( event.reason );
		};

		window.addEventListener( 'error', handleError );
		window.addEventListener( 'unhandledrejection', handleRejection );
		return () => {
			window.removeEventListener( 'error', handleError );
			window.removeEventListener( 'unhandledrejection', handleRejection );
		};
	}, [] );

	if ( ! isReady ) {
		return null;
	}

	return (
		<ErrorBoundary>
			<AppProvider
				client={ getClient() }
				locale={ locale }
				features={ features }
				onOpenFullView={ onOpenFullView }
			>
				<NotificationContent
					isDismissible={ isDismissible }
					constrainTabbing={ constrainTabbing }
				/>
			</AppProvider>
		</ErrorBoundary>
	);
};

export default NotificationApp;
