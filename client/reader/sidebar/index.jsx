import 'calypso/my-sites/sidebar/style.scss'; // Copy styles from the My Sites sidebar.
import './style.scss';
import { readSubscribedListsQuery, refetchSeenCounts } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { Icon, commentAuthorAvatar, plus, search } from '@wordpress/icons';
import clsx from 'clsx';
import i18n, { localize } from 'i18n-calypso';
import { Component, useEffect, useMemo } from 'react';
import { connect, useSelector } from 'react-redux';
import { withReaderOrganizations } from 'calypso/components/data/with-reader-organizations';
import { withCurrentRoute } from 'calypso/components/route';
import GlobalSidebar, { GLOBAL_SIDEBAR_EVENTS } from 'calypso/layout/global-sidebar';
import SidebarItem from 'calypso/layout/sidebar/item';
import SidebarMenu from 'calypso/layout/sidebar/menu';
import SidebarSeparator from 'calypso/layout/sidebar/separator';
import AppTitle from 'calypso/reader/components/app-title';
import ReaderConversationsIcon from 'calypso/reader/components/icons/conversations-icon';
import ReaderDiscoverIcon from 'calypso/reader/components/icons/discover-icon';
import ReaderLikesIcon from 'calypso/reader/components/icons/likes-icon';
import ReaderManageSubscriptionsIcon from 'calypso/reader/components/icons/manage-subscriptions-icon';
import ReaderSavedIcon from 'calypso/reader/components/icons/saved-icon';
import { preloadInbox } from 'calypso/reader/conversations/preload';
import { useSiteSubscriptions } from 'calypso/reader/data/site-subscriptions';
import { getTagStreamUrl } from 'calypso/reader/route';
import { recordAction, recordGaEvent } from 'calypso/reader/stats';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { hasReceivedRemotePreferences } from 'calypso/state/preferences/selectors';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import {
	openReaderSidebarLists,
	openReaderSidebarTags,
	toggleReaderSidebarLists,
	toggleReaderSidebarFollowing,
	toggleReaderSidebarTags,
} from 'calypso/state/reader-ui/sidebar/actions';
import {
	hasListsOpenPreference,
	hasTagsOpenPreference,
	isListsOpen,
	isFollowingOpen,
	isTagsOpen,
} from 'calypso/state/reader-ui/sidebar/selectors';
import getCurrentIntlCollator from 'calypso/state/selectors/get-current-intl-collator';
import { setNextLayoutFocus } from 'calypso/state/ui/layout-focus/actions';
import ReaderSidebarHelper from './helper';
import { ReaderSidebarCollapseToggle } from './reader-sidebar-collapse-toggle';
import ReaderSidebarConnections from './reader-sidebar-connections';
import { ReaderSidebarCustomize } from './reader-sidebar-customize';
import ReaderSidebarLists from './reader-sidebar-lists';
import ReaderSidebarNudges from './reader-sidebar-nudges';
import ReaderSidebarOrganizations from './reader-sidebar-organizations';
import ReaderSidebarRecent from './reader-sidebar-recent';
import ReaderSidebarTags from './reader-sidebar-tags';
import { useHiddenSidebarSections } from './use-hidden-sidebar-sections';

const TrackingKeys = {
	conversations: {
		action: 'clicked_reader_sidebar_conversations',
		gaEvent: 'Clicked Reader Sidebar Conversations',
		tracksEvent: 'calypso_reader_sidebar_conversations_clicked',
	},
	discover: {
		action: 'clicked_reader_sidebar_discover',
		gaEvent: 'Clicked Reader Sidebar Discover',
		tracksEvent: 'calypso_reader_sidebar_discover_clicked',
	},
	likeActivity: {
		action: 'clicked_reader_sidebar_like_activity',
		gaEvent: 'Clicked Reader Sidebar Like Activity',
		tracksEvent: 'calypso_reader_sidebar_like_activity_clicked',
	},
	manageSubscriptions: {
		action: 'clicked_reader_sidebar_manage_subscriptions',
		gaEvent: 'Clicked Reader Sidebar Manage Subscriptions',
		tracksEvent: 'calypso_reader_sidebar_manage_subscriptions_clicked',
	},
	saved: {
		action: 'clicked_reader_sidebar_saved',
		gaEvent: 'Clicked Reader Sidebar Saved',
		tracksEvent: 'calypso_reader_sidebar_saved_clicked',
	},
	addNew: {
		action: 'clicked_reader_sidebar_add_new',
		gaEvent: 'Clicked Reader Sidebar Add New',
		tracksEvent: 'calypso_reader_sidebar_add_new_clicked',
	},
	search: {
		action: 'clicked_reader_sidebar_search',
		gaEvent: 'Clicked Reader Sidebar Search',
		tracksEvent: 'calypso_reader_sidebar_search_clicked',
	},
};

/**
 * Loads every page of the shared site-subscriptions query once for the whole sidebar.
 */
function SyncAllSiteSubscriptions() {
	useSiteSubscriptions( { fetchAllPages: true }, { refetchOnMount: refetchSeenCounts } );
	return null;
}

function PreloadConversationsInbox() {
	const queryClient = useQueryClient();
	useEffect( () => {
		preloadInbox( queryClient );
	}, [ queryClient ] );
	return null;
}

export class ReaderSidebar extends Component {
	state = {};

	componentDidMount() {
		// If we're browsing a tag or list, open the sidebar menu
		this.openExpandableMenuForCurrentTagOrList();
	}

	componentDidUpdate( prevProps ) {
		if ( ! prevProps.hasReceivedRemotePreferences && this.props.hasReceivedRemotePreferences ) {
			this.openExpandableMenuForCurrentTagOrList();
		}
	}

	handleClick = ( event ) => {
		if ( ! event.isDefaultPrevented() && event.target.closest( 'a,span' ) ) {
			this.props.setNextLayoutFocus( 'content' );
		}
	};

	highlightNewTag( tagSlug ) {
		const tagStreamUrl = getTagStreamUrl( tagSlug );
		if ( tagStreamUrl !== page.current ) {
			setTimeout( function () {
				page( tagStreamUrl );
				window.scrollTo( 0, 0 );
			}, 0 );
		}
	}

	openExpandableMenuForCurrentTagOrList = () => {
		if ( ! this.props.hasReceivedRemotePreferences ) {
			return;
		}

		const pathParts = this.props.path.split( '/' );

		if ( this.props.path.startsWith( '/tag/' ) ) {
			const tagSlug = pathParts[ 2 ];
			if ( tagSlug ) {
				if ( ! this.props.isTagsOpen && ! this.props.hasTagsPreference ) {
					this.props.openTagsVisibility();
					this.setState( { currentTag: tagSlug } );
				}
			}
		}

		if ( this.props.path.startsWith( '/reader/list/' ) ) {
			const listOwner = pathParts[ 3 ];
			const listSlug = pathParts[ 4 ];
			if ( listOwner && listSlug ) {
				if ( ! this.props.isListsOpen && ! this.props.hasListsPreference ) {
					this.props.openListsVisibility();
					this.setState( { currentListOwner: listOwner, currentListSlug: listSlug } );
				}
			}
		}
	};

	handleGlobalSidebarMenuItemClick = ( path ) => {
		this.props.recordTracksEvent( GLOBAL_SIDEBAR_EVENTS.MENU_ITEM_CLICK, {
			section: 'read',
			path,
		} );
	};

	handleSidebarMenuClick = ( handler ) => ( event, path ) => {
		if ( handler ) {
			recordAction( handler.action );
			recordGaEvent( handler.gaEvent );
			this.props.recordReaderTracksEvent( handler.tracksEvent );
			this.handleGlobalSidebarMenuItemClick( path );
		}
	};

	handleToggleSectionHidden = ( section, hidden ) => {
		this.props.setSectionHidden?.( section, hidden );
		this.props.recordReaderTracksEvent?.( 'calypso_reader_sidebar_section_visibility_toggled', {
			section,
			visible: ! hidden,
		} );
	};

	renderSidebarMenu() {
		const { path, translate, hiddenSections = [], isHiddenSectionsReady = true } = this.props;
		const isSectionVisible = ( section ) =>
			isHiddenSectionsReady && ! hiddenSections.includes( section );

		return (
			<div className="sidebar-menu-container">
				<div className="reader-sidebar__title-row">
					<AppTitle />
					<div className="reader-sidebar__title-actions">
						<Button
							className={ clsx( 'reader-sidebar__title-action', {
								'is-selected': path.startsWith( '/reader/new' ),
							} ) }
							href="/reader/new"
							icon={ plus }
							iconSize={ 24 }
							label={ translate( 'New subscription' ) }
							showTooltip
							onClick={ ( event ) =>
								this.handleSidebarMenuClick( TrackingKeys.addNew )( event, '/reader/new' )
							}
						/>
						<Button
							className={ clsx( 'reader-sidebar__title-action', {
								'is-selected': path.startsWith( '/discover/search' ),
							} ) }
							href="/discover/search"
							icon={ search }
							iconSize={ 24 }
							label={ translate( 'Search' ) }
							showTooltip
							onClick={ ( event ) =>
								this.handleSidebarMenuClick( TrackingKeys.search )( event, '/discover/search' )
							}
						/>
						<ReaderSidebarCollapseToggle />
					</div>
				</div>
				<SidebarMenu>
					<li className="reader-sidebar__section-header" role="presentation">
						<span role="heading" aria-level="3">
							{ translate( 'Explore' ) }
						</span>
					</li>

					<SidebarItem
						className={ clsx( 'sidebar-streams__discover', {
							selected: path.startsWith( '/discover' ),
						} ) }
						label={ translate( 'Discover' ) }
						onNavigate={ this.handleSidebarMenuClick( TrackingKeys.discover ) }
						customIcon={ <ReaderDiscoverIcon viewBox="0 0 24 24" /> }
						link="/discover"
					/>

					<SidebarItem
						className={ ReaderSidebarHelper.itemLinkClassStartsWithOneOf(
							[ '/reader/conversations/inbox' ],
							path,
							{ 'sidebar-streams__conversations': true }
						) }
						label={ translate( 'Conversations' ) }
						onNavigate={ this.handleSidebarMenuClick( TrackingKeys.conversations ) }
						customIcon={ <ReaderConversationsIcon iconSize={ 24 } viewBox="0 0 24 24" /> }
						link="/reader/conversations/inbox"
					/>

					<li className="reader-sidebar__section-header" role="presentation">
						<HStack justify="space-between" alignment="center" spacing={ 1 }>
							<span role="heading" aria-level="3">
								{ translate( 'Feeds' ) }
							</span>
							<ReaderSidebarCustomize
								hiddenSections={ hiddenSections }
								isReady={ isHiddenSectionsReady }
								onToggleSectionHidden={ this.handleToggleSectionHidden }
							/>
						</HStack>
					</li>

					<li className="sidebar-streams__following">
						<ReaderSidebarRecent
							onClick={ this.props.toggleFollowingVisibility }
							isOpen={ this.props.isFollowingOpen }
							path={ path }
						/>
					</li>

					{ this.props.organizations && (
						<ReaderSidebarOrganizations organizations={ this.props.organizations } path={ path } />
					) }

					{ isEnabled( 'reader/social' ) && isSectionVisible( 'social' ) && (
						<ReaderSidebarConnections path={ path } />
					) }

					{ isSectionVisible( 'lists' ) && (
						<ReaderSidebarLists
							lists={ this.props.subscribedLists }
							path={ path }
							isOpen={ this.props.isListsOpen }
							onClick={ this.props.toggleListsVisibility }
							currentListOwner={ this.state.currentListOwner }
							currentListSlug={ this.state.currentListSlug }
						/>
					) }

					{ isSectionVisible( 'tags' ) && (
						<ReaderSidebarTags
							tags={ this.props.followedTags }
							path={ path }
							isOpen={ this.props.isTagsOpen }
							onClick={ this.props.toggleTagsVisibility }
							onFollowTag={ this.highlightNewTag }
							currentTag={ this.state.currentTag }
						/>
					) }

					<li className="reader-sidebar__section-header" role="presentation">
						<span role="heading" aria-level="3">
							{ translate( 'Library' ) }
						</span>
					</li>

					{ isEnabled( 'reader/saved-posts' ) && (
						<SidebarItem
							label={ translate( 'Saved' ) }
							onNavigate={ this.handleSidebarMenuClick( TrackingKeys.saved ) }
							customIcon={ <ReaderSavedIcon viewBox="0 0 24 24" /> }
							link="/read/saved"
							className={ ReaderSidebarHelper.itemLinkClass( '/read/saved', path, {
								'sidebar-streams__saved': true,
							} ) }
						/>
					) }

					<SidebarItem
						label={ translate( 'Likes' ) }
						onNavigate={ this.handleSidebarMenuClick( TrackingKeys.likeActivity ) }
						customIcon={ <ReaderLikesIcon viewBox="0 0 24 24" /> }
						link="/activities/likes"
						className={ ReaderSidebarHelper.itemLinkClass( '/activities/likes', path, {
							'sidebar-activity__likes': true,
						} ) }
					/>

					<li className="reader-sidebar__section-header" role="presentation">
						<span role="heading" aria-level="3">
							{ translate( 'Account' ) }
						</span>
					</li>

					<SidebarItem
						label={ translate( 'New subscription' ) }
						onNavigate={ () => recordReaderTracksEvent( 'calypso_reader_sidebar_add_new_clicked' ) }
						customIcon={ <Icon className="sidebar__menu-icon" icon={ plus } viewBox="2 0 24 24" /> }
						link="/reader/new"
					/>

					<SidebarItem
						className={ ReaderSidebarHelper.itemLinkClass( '/reader/subscriptions', path, {
							'sidebar-streams__manage-subscriptions': true,
						} ) }
						label={ translate( 'Manage subscriptions' ) }
						onNavigate={ this.handleSidebarMenuClick( TrackingKeys.manageSubscriptions ) }
						customIcon={ <ReaderManageSubscriptionsIcon size={ 24 } viewBox="0 0 24 24" /> }
						link="/reader/subscriptions"
					/>

					<SidebarItem
						label={ translate( 'Reader profile' ) }
						onNavigate={ () => recordReaderTracksEvent( 'calypso_reader_sidebar_profile_clicked' ) }
						customIcon={
							<Icon
								className="sidebar__menu-icon"
								icon={ commentAuthorAvatar }
								viewBox="2 0 24 24"
							/>
						}
						link="/reader/users/me"
					/>

					{ /*
					Keep a separator at the end to avoid having the last item covered by browser breadcrumbs,
					url links when hovering other items, etc. Otherwise when a user scrolls to the end of the
					sidebar, their cursor is generally on other menu items causing the urls to popup in the
					bottom right and obscure view the last menu item.
				*/ }
					<SidebarSeparator />
				</SidebarMenu>
			</div>
		);
	}

	render() {
		return (
			<GlobalSidebar
				path={ this.props.path }
				onClick={ this.handleClick }
				siteTitle={ i18n.translate( 'Reader' ) }
			>
				<SyncAllSiteSubscriptions />
				<PreloadConversationsInbox />
				{ this.renderSidebarMenu() }
				<ReaderSidebarNudges />
			</GlobalSidebar>
		);
	}
}

function withSubscribedLists( WrappedComponent ) {
	return function WithSubscribedLists( props ) {
		const { data } = useQuery( {
			...readSubscribedListsQuery(),
			refetchOnMount: refetchSeenCounts,
		} );
		const collator = useSelector( getCurrentIntlCollator );
		const subscribedLists = useMemo( () => {
			if ( ! data?.lists ) {
				return [];
			}
			return [ ...data.lists ].sort( ( a, b ) => collator.compare( a.title, b.title ) );
		}, [ data, collator ] );
		return <WrappedComponent { ...props } subscribedLists={ subscribedLists } />;
	};
}

function withHiddenSidebarSections( WrappedComponent ) {
	return function WithHiddenSidebarSections( props ) {
		const { hiddenSections, isReady, setSectionHidden } = useHiddenSidebarSections();
		return (
			<WrappedComponent
				{ ...props }
				hiddenSections={ hiddenSections }
				isHiddenSectionsReady={ isReady }
				setSectionHidden={ setSectionHidden }
			/>
		);
	};
}

export default withHiddenSidebarSections(
	withSubscribedLists(
		withCurrentRoute(
			withReaderOrganizations(
				connect(
					( state ) => {
						return {
							hasListsPreference: hasListsOpenPreference( state ),
							hasReceivedRemotePreferences: hasReceivedRemotePreferences( state ),
							hasTagsPreference: hasTagsOpenPreference( state ),
							isListsOpen: isListsOpen( state ),
							isFollowingOpen: isFollowingOpen( state ),
							isTagsOpen: isTagsOpen( state ),
						};
					},
					{
						openListsVisibility: openReaderSidebarLists,
						openTagsVisibility: openReaderSidebarTags,
						recordReaderTracksEvent,
						recordTracksEvent,
						setNextLayoutFocus,
						toggleListsVisibility: toggleReaderSidebarLists,
						toggleFollowingVisibility: toggleReaderSidebarFollowing,
						toggleTagsVisibility: toggleReaderSidebarTags,
					}
				)( localize( ReaderSidebar ) )
			)
		)
	)
);
