import {
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
	__experimentalHeading as Heading,
	Button,
	CardFooter,
	CardHeader,
} from '@wordpress/components';
import '@wordpress/components/build-style/style.css';
import { __ } from '@wordpress/i18n';
import { Tabs } from '@wordpress/ui';
import { useEffect, useCallback, useRef, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { isTyping, modifierKeyIsActive } from '../../panel/helpers/input';
import { recordTracksEvent } from '../../panel/helpers/stats';
import getKeyboardShortcutsEnabled from '../../panel/state/selectors/get-keyboard-shortcuts-enabled';
import { getFilters } from '../../panel/templates/filters';
import { useAppContext, useOpenFullView } from '../context';
import ErrorBoundary from '../error-boundary';
import NoteList from '../note-list';
import CloseButton from '../templates/close-button';
import NotePanelActions from './actions';
import MarkAllAsRead from './mark-all-read';
import type { FilterName } from '../types';

export const getNotificationTabs = () =>
	Object.values( getFilters() ).map( ( { name, label } ) => ( {
		name,
		title: label,
	} ) );

/** The hook a host's local tab gives for the count beside its title, if it has one. */
const getTabBadgeHook = ( name: string ) =>
	( getFilters() as Record< string, { useBadge?: () => number } > )[ name ]?.useBadge;

/** The count a host's local tab shows beside its title, from the filter's `useBadge` hook. */
const TabCount = ( { useBadge }: { useBadge: () => number } ) => {
	const count = useBadge();
	return count > 0 ? <span className="wpnc-app__tab-count">{ count }</span> : null;
};

type NotePanelProps = {
	isDismissible?: boolean;
	headingLevel?: 1 | 2 | 3;
	actions?: ReactNode;
	openNoteOnArrowKeys?: boolean;
	/** Offers to mark every unread notification as read, on the tabs that list them all. */
	showMarkAllAsRead?: boolean;
	filterName: FilterName;
	/** Shows another tab. The host also closes the open note, which may not be on the new tab. */
	setFilterName: ( filterName: FilterName ) => void;
	selectedNoteId: string | undefined;
	setSelectedNoteId: ( noteId: string | undefined ) => void;
};

const NotePanel = ( {
	isDismissible,
	headingLevel = 3,
	actions = <NotePanelActions />,
	openNoteOnArrowKeys,
	showMarkAllAsRead,
	filterName,
	setFilterName,
	selectedNoteId,
	setSelectedNoteId,
}: NotePanelProps ) => {
	const notificationTabs = getNotificationTabs();
	const tabRefs = useRef< Record< string, HTMLButtonElement > >( {} );
	const { hasNavigationShortcuts } = useAppContext();
	const keyboardShortcutsAreEnabled =
		useSelector( getKeyboardShortcutsEnabled ) && hasNavigationShortcuts;
	const selectedTabRef = useRef< string >( filterName );
	const openFullView = useOpenFullView( { filterName, noteId: selectedNoteId } );

	const handleSelect = useCallback(
		( tabId: string | null | undefined, source: 'tab' | 'shortcut' ) => {
			if ( tabId ) {
				if ( tabId !== selectedTabRef.current ) {
					selectedTabRef.current = tabId;
					recordTracksEvent( 'calypso_notification_tab_select', { tab: tabId, source } );
				}
				setFilterName( tabId as FilterName );
			}
		},
		[ setFilterName ]
	);

	useEffect( () => {
		const stopEvent = ( event: KeyboardEvent ) => {
			event.stopPropagation();
			event.preventDefault();
		};

		const handleKeyDown = ( event: KeyboardEvent ) => {
			if ( ! keyboardShortcutsAreEnabled ) {
				return;
			}
			if ( modifierKeyIsActive( event ) || isTyping( event ) ) {
				return;
			}
			if ( selectedNoteId ) {
				return;
			}

			const shortcutToTabId: Record< string, string > = {
				a: 'all',
				u: 'unread',
				c: 'comments',
				f: 'follows',
				s: 'follows', // It’s more intuitive to use s, since we display “Subscribes.”
				l: 'likes',
			};

			const tabId = shortcutToTabId[ event.key ];
			if ( tabId ) {
				stopEvent( event );
				handleSelect( tabId, 'shortcut' );

				// Ensure that keyboard navigation focuses on the selected tab.
				tabRefs.current[ tabId ]?.focus();
			}
		};

		window.addEventListener( 'keydown', handleKeyDown, false );
		return () => {
			window.removeEventListener( 'keydown', handleKeyDown, false );
		};
	}, [ tabRefs, handleSelect, keyboardShortcutsAreEnabled, selectedNoteId ] );

	return (
		<Tabs.Root
			className="wpnc-app__tabs"
			value={ filterName }
			onValueChange={ ( tabId ) => handleSelect( tabId, 'tab' ) }
		>
			<CardHeader
				isBorderless
				size="small"
				style={ { flexDirection: 'column', alignItems: 'stretch', paddingBottom: 0 } }
			>
				<VStack>
					<HStack>
						<HStack justify="flex-start">
							<Heading
								level={ headingLevel }
								size={ 15 }
								weight="var(--wpds-typography-font-weight-emphasis, 600)"
							>
								{ __( 'Notifications' ) }
							</Heading>
						</HStack>
						<HStack justify="flex-end">
							{ actions }
							{ isDismissible && <CloseButton /> }
						</HStack>
					</HStack>
					<Tabs.List variant="minimal" activateOnFocus>
						{ notificationTabs.map( ( { name, title } ) => (
							<Tabs.Tab
								key={ name }
								value={ name }
								ref={ ( element: HTMLButtonElement ) => {
									tabRefs.current[ name ] = element;
								} }
							>
								{ title }
								{ getTabBadgeHook( name ) && (
									<TabCount useBadge={ getTabBadgeHook( name ) as () => number } />
								) }
							</Tabs.Tab>
						) ) }
					</Tabs.List>
				</VStack>
			</CardHeader>
			{ showMarkAllAsRead && ( filterName === 'all' || filterName === 'unread' ) && (
				<MarkAllAsRead onFocusLost={ () => tabRefs.current[ filterName ]?.focus() } />
			) }
			{ notificationTabs.map( ( { name } ) => (
				// The list inside is focusable, so the panel needn't be a tab stop of its own.
				<Tabs.Panel key={ name } value={ name } className="wpnc-app__tab-panel" tabIndex={ -1 }>
					{ /* Scope the boundary to the list content so a render error there
					   leaves the header controls (tabs, settings) intact and only
					   overlays the message, instead of collapsing the whole panel.
					   Only the active panel renders it: the outgoing one stays mounted
					   while it hides. */ }
					{ name === filterName && (
						<ErrorBoundary>
							{ /* Key by `filterName` so switching tabs remounts the list. The tab
							   filter is applied outside the DataViews `view`, so DataViews'
							   infinite-scroll row accumulation would otherwise carry stale
							   notes from the previously selected tab. */ }
							<NoteList
								key={ filterName }
								filterName={ filterName }
								selectedNoteId={ selectedNoteId }
								setSelectedNoteId={ setSelectedNoteId }
								openNoteOnArrowKeys={ openNoteOnArrowKeys }
							/>
						</ErrorBoundary>
					) }
				</Tabs.Panel>
			) ) }
			{ openFullView && (
				<CardFooter size="xSmall" justify="center">
					<Button
						className="wpnc-app__full-view"
						variant="tertiary"
						size="compact"
						onClick={ openFullView }
					>
						{ __( 'Open full view' ) }
					</Button>
				</CardFooter>
			) }
		</Tabs.Root>
	);
};

export default NotePanel;
