import { __experimentalHStack as HStack } from '@wordpress/components';
import { useConstrainedTabbing } from '@wordpress/compose';
import clsx from 'clsx';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Provider } from 'react-redux';
import repliesCache from '../panel/comment-replies-cache';
import { isTyping, modifierKeyIsActive } from '../panel/helpers/input';
import { logError } from '../panel/helpers/log-error';
import { store } from '../panel/state';
import actions from '../panel/state/actions';
import { addListeners, removeListeners } from '../panel/state/create-listener-middleware';
import getIsPanelOpen from '../panel/state/selectors/get-is-panel-open';
import getKeyboardShortcutsEnabled from '../panel/state/selectors/get-keyboard-shortcuts-enabled';
import { interceptLinks } from '../panel/utils/link-interceptor';
import { getClient, initClient, showNotes } from './client';
import { AppProvider, NoteOpenContext, type FullView } from './context';
import ErrorBoundary from './error-boundary';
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

const defaultHandlers = {
	APP_REFRESH_NOTES: [
		( _store: any, action: any ) => {
			const client = getClient();
			if ( ! client ) {
				return;
			}

			if ( 'boolean' === typeof action.isVisible ) {
				// Use this.props instead of destructuring isShowing, so that this uses
				// the value on props at any given time and not only the value that was
				// present on initial mount.
				client.setVisibility.call( client, {
					isShowing: getIsPanelOpen( _store.getState() ),
					isVisible: action.isVisible,
				} );
			}

			client.refreshNotes.call( client );
		},
	],
};

const NotificationContent = ( {
	isDismissible,
	constrainTabbing,
	isMarkAllAsReadEnabled,
	onDetailOpenChange,
	sideBySide,
}: {
	isDismissible: boolean;
	constrainTabbing: boolean;
	isMarkAllAsReadEnabled: boolean;
	onDetailOpenChange?: ( open: boolean ) => void;
	sideBySide?: boolean;
} ) => {
	const [ filterName, setFilterName ] = useState< FilterName >( 'all' );
	const [ selectedNoteId, setSelectedNoteId ] = useState< string | undefined >( undefined );
	const isDetailOpen = selectedNoteId !== undefined;
	const layout = sideBySide ? 'side' : 'navigation';

	const changeFilter = useCallback( ( name: FilterName ) => {
		setFilterName( name );
		// Clear the selection — a note from the previous filter would
		// otherwise stay rendered in the detail pane while the list
		// switches to the new filter's notes.
		setSelectedNoteId( undefined );
	}, [] );

	// Hold the last selected note id so it keeps rendering through the
	// slide-out animation.
	const [ exitingNoteId, setExitingNoteId ] = useState< string | undefined >( undefined );
	useEffect( () => {
		if ( selectedNoteId !== undefined ) {
			setExitingNoteId( selectedNoteId );
		}
	}, [ selectedNoteId ] );
	const detailPane = useRef< HTMLDivElement >( null );
	const displayedNoteId = selectedNoteId ?? exitingNoteId;

	const detailVisible = displayedNoteId !== undefined;

	useEffect( () => {
		onDetailOpenChange?.( detailVisible );
	}, [ detailVisible, onDetailOpenChange ] );

	useEffect( () => {
		if ( isDetailOpen || exitingNoteId === undefined ) {
			return;
		}

		const slide = detailPane.current
			?.getAnimations?.()
			.find(
				( animation ) =>
					'transitionProperty' in animation && animation.transitionProperty === 'transform'
			);
		if ( ! slide ) {
			setExitingNoteId( undefined );
			return;
		}

		let active = true;
		const finish = () => {
			if ( active ) {
				setExitingNoteId( undefined );
			}
		};
		slide.finished.then( finish, finish );
		return () => {
			active = false;
		};
	}, [ isDetailOpen, exitingNoteId ] );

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
			data-notes-layout={ sideBySide === undefined ? undefined : layout }
			spacing={ 0 }
			alignment="stretch"
			onClick={ ( event: MouseEvent< HTMLDivElement > ) =>
				store.dispatch( interceptLinks( event ) )
			}
		>
			<div
				className={ clsx( 'wpnc-app__detail-pane', { 'is-open': isDetailOpen } ) }
				ref={ detailPane }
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
							sideBySide={ sideBySide }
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
					showMarkAllAsRead={ isMarkAllAsReadEnabled }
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
	isViewSettingsEnabled = false,
	isMarkAsUnreadEnabled = false,
	isMarkAllAsReadEnabled = false,
	onOpenFullView,
	onDetailOpenChange,
	sideBySide,
	tracksSurface,
	actionHandlers = {},
	wpcom,
}: {
	locale?: string;
	isDismissible?: boolean;
	constrainTabbing?: boolean;
	isViewSettingsEnabled?: boolean;
	isMarkAsUnreadEnabled?: boolean;
	/** Offers to mark every unread notification as read, under the tabs. */
	isMarkAllAsReadEnabled?: boolean;
	onOpenFullView?: ( view: FullView ) => void;
	onDetailOpenChange?: ( open: boolean ) => void;
	sideBySide?: boolean;
	/** Where the host shows the panel, added to the Tracks events the panel records. */
	tracksSurface?: TracksSurface;
	actionHandlers?: any;
	wpcom: any;
} ) => {
	const [ isReady, setIsReady ] = useState( !! getClient() );

	useTracksSurface( tracksSurface );

	useEffect( () => {
		initClient( wpcom, { includeNoteContext: isViewSettingsEnabled } );
		setIsReady( true );

		store.dispatch( { type: 'APP_IS_READY' } );

		return showNotes();
	}, [ wpcom, isViewSettingsEnabled ] );

	useEffect( () => {
		getClient()?.setLocale( locale );
	}, [ locale ] );

	useEffect( () => {
		store.dispatch( addListeners( actionHandlers ) );
		store.dispatch( addListeners( defaultHandlers ) );

		return () => {
			store.dispatch( removeListeners( actionHandlers ) );
			store.dispatch( removeListeners( defaultHandlers ) );
		};
	}, [ actionHandlers ] );

	useEffect( () => {
		store.dispatch( actions.ui.enableKeyboardShortcuts() );

		return markPanelMounted();
	}, [] );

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

	useEffect( () => {
		const stopEvent = ( event: KeyboardEvent ) => {
			event.stopPropagation();
			event.preventDefault();
		};

		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( ! getKeyboardShortcutsEnabled( store.getState() ) ) {
				return;
			}
			if ( modifierKeyIsActive( event ) || isTyping( event ) ) {
				return;
			}
			switch ( event.key ) {
				case 'n':
					stopEvent( event );
					store.dispatch( actions.ui.closePanel() );
					break;
				case 'i':
					stopEvent( event );
					store.dispatch( actions.ui.toggleShortcutsPopover() );
					break;
			}
		};

		window.addEventListener( 'keydown', handleKeyDown, false );
		return () => {
			window.removeEventListener( 'keydown', handleKeyDown, false );
		};
	}, [] );

	if ( ! isReady ) {
		return null;
	}

	return (
		<ErrorBoundary>
			<Provider store={ store }>
				<AppProvider
					client={ getClient() }
					locale={ locale }
					isViewSettingsEnabled={ isViewSettingsEnabled }
					isMarkAsUnreadEnabled={ isMarkAsUnreadEnabled }
					onOpenFullView={ onOpenFullView }
				>
					<NotificationContent
						sideBySide={ sideBySide }
						onDetailOpenChange={ onDetailOpenChange }
						isDismissible={ isDismissible }
						constrainTabbing={ constrainTabbing }
						isMarkAllAsReadEnabled={ isMarkAllAsReadEnabled }
					/>
				</AppProvider>
			</Provider>
		</ErrorBoundary>
	);
};

export default NotificationApp;
