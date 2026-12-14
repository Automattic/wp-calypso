import './style.scss';

import { DropdownMenu, MenuGroup, MenuItem, MenuItemsChoice } from '@wordpress/components';
import { check, moreHorizontal, trash } from '@wordpress/icons';
import { fixMe, useTranslate } from 'i18n-calypso';
import {
	useSeenPostsPreferenceEnabled,
	useMarkAllAsSeenMutation,
} from 'calypso/reader/data/seen-posts';
import { useUnsubscribeWithUndo } from 'calypso/reader/data/site-subscriptions/use-unsubscribe-with-undo';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import type { SidebarSiteSortOrder } from '../site-sort';

type MoreMenuActionsProps = {
	feedIds: number[];
	feedUrls: string[];
	identifier: string;
	source: string;
	unseenCount: number;

	// Props for the single feed case.
	isSingleFeed?: boolean;
	siteName?: string;
	onUnsubscribed?: () => void;

	// Props for section headers that support site sorting.
	sortOrder?: SidebarSiteSortOrder;
	onSortChange?: ( sortOrder: SidebarSiteSortOrder ) => void;
};

export default function MoreMenuActions( {
	identifier,
	isSingleFeed = true,
	feedIds,
	feedUrls,
	source,
	unseenCount,
	siteName,
	onUnsubscribed,
	sortOrder,
	onSortChange,
}: MoreMenuActionsProps ) {
	const translate = useTranslate();
	const isSeenEnabled = useSeenPostsPreferenceEnabled();
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const { mutate: markAllAsSeen } = useMarkAllAsSeenMutation();
	const unsubscribeWithUndo = useUnsubscribeWithUndo();

	const handleMarkAllAsSeen = () => {
		recordReaderTracksEvent( 'calypso_reader_mark_all_as_seen_clicked', { source } );
		markAllAsSeen( { identifier, feedIds, feedUrls } );
	};

	const handleUnsubscribe = () => {
		// A single feed always carries exactly one URL.
		const feedUrl = isSingleFeed ? feedUrls[ 0 ] : undefined;
		if ( ! feedUrl ) {
			return;
		}

		unsubscribeWithUndo( { feedUrl, siteName, source } );
		onUnsubscribed?.();
	};

	const handleSortChange = ( nextSort: SidebarSiteSortOrder ) => {
		if ( nextSort === sortOrder ) {
			return;
		}
		recordReaderTracksEvent( 'calypso_reader_sidebar_sort_changed', {
			source,
			sort: nextSort,
		} );
		onSortChange?.( nextSort );
	};

	// The trigger sits inside an <a href> (menu-item rows) or an <a> with a
	// click handler (section header). stopPropagation prevents the row's own
	// click handler from firing; preventDefault stops the browser from
	// following the row's href.
	const swallowClick = ( event: React.MouseEvent ) => {
		event.stopPropagation();
		event.preventDefault();
	};

	// Only stop propagation for the keys that would activate the surrounding
	// row (Enter fires SidebarHeading's onClick; Space activates buttons).
	// Leave Tab, arrow keys, etc. alone so keyboard navigation still works.
	const swallowActivationKey = ( event: React.KeyboardEvent ) => {
		if ( event.key === 'Enter' || event.key === ' ' ) {
			event.stopPropagation();
		}
	};

	const title = isSingleFeed
		? ( fixMe( {
				text: 'Mark as read',
				newCopy: translate( 'Mark as read' ),
				oldCopy: translate( 'Mark as seen' ),
			} ) as string )
		: ( fixMe( {
				text: 'Mark all as read',
				newCopy: translate( 'Mark all as read' ),
				oldCopy: translate( 'Mark all as seen' ),
			} ) as string );

	const hasMarkAsRead = isSeenEnabled;
	const hasUnsubscribe = isSingleFeed && feedUrls.length === 1;
	const hasSort = Boolean( sortOrder && onSortChange );

	// Section headers can end up with no applicable actions at all.
	if ( ! hasMarkAsRead && ! hasUnsubscribe && ! hasSort ) {
		return null;
	}

	const sortChoices: { value: SidebarSiteSortOrder; label: string }[] = [
		{
			value: 'recent',
			label: translate( 'Recent', { context: 'Sort order for sidebar sites' } ) as string,
		},
		{
			value: 'alphabetical',
			label: translate( 'Alphabetical', { context: 'Sort order for sidebar sites' } ) as string,
		},
	];

	return (
		// eslint-disable-next-line jsx-a11y/no-static-element-interactions
		<span
			className="sidebar__more-menu"
			onClick={ swallowClick }
			onKeyDown={ swallowActivationKey }
		>
			<DropdownMenu
				icon={ moreHorizontal }
				label={ translate( 'More actions' ) as string }
				className="sidebar__more-menu-dropdown"
				popoverProps={ {
					className: 'sidebar__more-menu-dropdown-content',
					focusOnMount: true,
					placement: 'bottom-end',
				} }
			>
				{ ( { onClose } ) => (
					<>
						{ hasMarkAsRead && (
							<MenuGroup>
								<MenuItem
									icon={ check }
									iconPosition="left"
									disabled={ unseenCount === 0 }
									onClick={ () => {
										handleMarkAllAsSeen();
										onClose();
									} }
								>
									{ title }
								</MenuItem>
							</MenuGroup>
						) }
						{ hasUnsubscribe && (
							<MenuGroup>
								<MenuItem
									icon={ trash }
									iconPosition="left"
									onClick={ () => {
										handleUnsubscribe();
										onClose();
									} }
								>
									{ translate( 'Unsubscribe' ) }
								</MenuItem>
							</MenuGroup>
						) }
						{ hasSort && sortOrder && (
							<MenuGroup label={ translate( 'Sort by' ) as string }>
								<MenuItemsChoice
									choices={ sortChoices }
									value={ sortOrder }
									onSelect={ ( value ) => {
										handleSortChange( value as SidebarSiteSortOrder );
										onClose();
									} }
								/>
							</MenuGroup>
						) }
					</>
				) }
			</DropdownMenu>
		</span>
	);
}
