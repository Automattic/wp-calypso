import './style.scss';
import page from '@automattic/calypso-router';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import React, { useState } from 'react';
import { useSelector } from 'react-redux';
import { SiteIcon } from 'calypso/blocks/site-icon';
import AutoDirection from 'calypso/components/auto-direction';
import { useLocalizedMoment } from 'calypso/components/localized-moment';
import ExpandableSidebarMenu from 'calypso/layout/sidebar/expandable';
import ReaderUnreadCount from 'calypso/layout/sidebar/reader-unread-count';
import { useSeenPostsPreferenceEnabled } from 'calypso/reader/data/seen-posts';
import { useSubscribedFeedsInfo, useSubscribedSites } from 'calypso/reader/data/site-subscriptions';
import { getReaderSidebarSiteName } from 'calypso/reader/get-helpers';
import MoreMenuActions from 'calypso/reader/sidebar/more-menu-actions';
import { recordAction, recordGaEvent } from 'calypso/reader/stats';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';
import { getSelectedRecentFeedId } from 'calypso/state/reader-ui/sidebar/selectors';
import { AppState } from 'calypso/types';
import { MenuItem, MenuItemLink } from '../menu';
import { useSidebarSiteSort, useSortedSidebarSites, type SidebarSiteSortOrder } from '../site-sort';
import type { SiteSubscriptionItem } from '@automattic/api-core';

type Props = {
	isOpen: boolean;
	onClick: () => void;
	path: string;
	className: string;
};

const SITE_DISPLAY_CUTOFF = 5;
const RECENT_PATH_REGEX = /^\/reader(?:\/recent\/\d+)?\/?(?:\?|$)/;

const ReaderSidebarRecent = ( { isOpen, onClick, path, className }: Props ): React.JSX.Element => {
	const translate = useTranslate();
	const [ showAllSites, setShowAllSites ] = useState( false );
	const sites = useSubscribedSites();
	const [ sortOrder, setSortOrder ] = useSidebarSiteSort( 'following' );
	const sortedSites = useSortedSidebarSites( sites, sortOrder );
	const feedsInfo = useSubscribedFeedsInfo();
	const isSeenEnabled = useSeenPostsPreferenceEnabled();
	const selectedSiteFeedId = useSelector< AppState, number | null >( getSelectedRecentFeedId );
	const moment = useLocalizedMoment();
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const isRecentStream = RECENT_PATH_REGEX.test( path );

	const isSelectedSite = ( site: SiteSubscriptionItem ) =>
		selectedSiteFeedId !== null &&
		site.feed_ID != null &&
		Number( site.feed_ID ) === selectedSiteFeedId;

	const hasUnreadSites =
		isSeenEnabled && sortedSites.some( ( site ) => ( site.unseen_count ?? 0 ) > 0 );

	let collapsedSites: SiteSubscriptionItem[];
	if ( sortOrder === 'alphabetical' && hasUnreadSites ) {
		collapsedSites = sortedSites.filter(
			( site ) => ( site.unseen_count ?? 0 ) > 0 || isSelectedSite( site )
		);
	} else {
		collapsedSites = sortedSites.slice( 0, SITE_DISPLAY_CUTOFF );
		const selectedSite = sortedSites.find( isSelectedSite );
		if ( selectedSite && ! collapsedSites.includes( selectedSite ) ) {
			collapsedSites = [ ...collapsedSites, selectedSite ];
		}
	}

	const sitesToShow = showAllSites ? sortedSites : collapsedSites;
	const shouldShowViewMoreButton = collapsedSites.length < sortedSites.length;

	const handleSortChange = ( nextSort: SidebarSiteSortOrder ) => {
		setSortOrder( nextSort );
		setShowAllSites( false );
	};

	const toggleShowAllSites = () => {
		setShowAllSites( ! showAllSites );
	};

	const trackMenuClick = ( feedId: number | null ) => {
		// Analytics.
		if ( feedId ) {
			recordAction( 'clicked_reader_sidebar_followed_single_site' );
			recordGaEvent( 'Clicked Reader Sidebar Followed Single Site' );
			recordReaderTracksEvent( 'calypso_reader_sidebar_followed_single_site_clicked' );
		} else {
			recordAction( 'clicked_reader_sidebar_followed_sites' );
			recordGaEvent( 'Clicked Reader Sidebar Followed Sites' );
			recordReaderTracksEvent( 'calypso_reader_sidebar_followed_sites_clicked' );
		}
	};

	const selectMenu = () => {
		trackMenuClick( null );
		page( '/reader' );
	};

	return (
		<ExpandableSidebarMenu
			onClick={ selectMenu }
			expanded={ isOpen }
			title={ translate( 'Recent' ) }
			disableFlyout
			className={ clsx( 'reader-sidebar-recent', 'has-counts', className, {
				'sidebar__menu--selected': isRecentStream && ( ! isOpen || selectedSiteFeedId === null ),
			} ) }
			customCount={
				isSeenEnabled ? <ReaderUnreadCount count={ feedsInfo.unseenCount } /> : undefined
			}
			icon={ null }
			materialIcon={ null }
			materialIconStyle={ null }
			expandableIconClick={ onClick }
			moreMenuActions={
				<MoreMenuActions
					identifier="following"
					isSingleFeed={ false }
					feedIds={ feedsInfo.feedIds }
					feedUrls={ feedsInfo.feedUrls }
					source="sidebar-recent-header"
					unseenCount={ feedsInfo.unseenCount }
					sortOrder={ sortOrder }
					onSortChange={ handleSortChange }
				/>
			}
		>
			{ sitesToShow.map( ( site ) => {
				const displayName = getReaderSidebarSiteName( site );
				const unseenCount = site.unseen_count ?? 0;
				const feedId = site.feed_ID ? Number( site.feed_ID ) : null;

				return (
					<MenuItem key={ site.ID } selected={ isRecentStream && feedId === selectedSiteFeedId }>
						<AutoDirection>
							<MenuItemLink
								href={ `/reader/recent/${ feedId }` }
								className={ clsx( 'reader-sidebar-recent__item sidebar__menu-link' ) }
								onClick={ () => trackMenuClick( feedId ) }
							>
								<SiteIcon iconUrl={ site.site_icon } size={ 22 } />
								<span title={ displayName } className="sidebar__menu-item-sitename">
									<span>{ displayName }</span>
									{ site.last_updated && (
										<span className="sidebar__menu-item-last-updated">
											{ moment( new Date( site.last_updated ) ).fromNow() }
										</span>
									) }
								</span>
								<span className="sidebar__actions-and-count">
									{ feedId && site.feed_URL && (
										<MoreMenuActions
											identifier={ `feed:${ feedId }` }
											feedIds={ [ feedId ] }
											feedUrls={ [ site.feed_URL ] }
											source="sidebar-recent-item"
											unseenCount={ unseenCount }
											siteName={ displayName }
											onUnsubscribed={ () => {
												if ( feedId === selectedSiteFeedId ) {
													page( '/reader' );
												}
											} }
										/>
									) }
									{ isSeenEnabled && <ReaderUnreadCount count={ unseenCount } /> }
								</span>
							</MenuItemLink>
						</AutoDirection>
					</MenuItem>
				);
			} ) }
			{ shouldShowViewMoreButton && (
				<MenuItem selected={ showAllSites }>
					<MenuItemLink className="view-more-link" onClick={ toggleShowAllSites }>
						<span>{ showAllSites ? translate( 'View less' ) : translate( 'View more' ) }</span>
					</MenuItemLink>
				</MenuItem>
			) }
		</ExpandableSidebarMenu>
	);
};

export default ReaderSidebarRecent;
