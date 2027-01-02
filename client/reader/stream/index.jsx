import './style.scss';
import { recordTracksEvent } from '@automattic/calypso-analytics';
import { isDefaultLocale } from '@automattic/i18n-utils';
import { times } from '@automattic/js-utils';
import clsx from 'clsx';
import { localize, useTranslate } from 'i18n-calypso';
import { createRef, Component, Fragment } from 'react';
import * as React from 'react';
import { connect, useDispatch } from 'react-redux';
import AppPromo from 'calypso/blocks/app-promo';
import { usePostLikes } from 'calypso/components/data/post-likes';
import InfiniteList from 'calypso/components/infinite-list';
import ListEnd from 'calypso/components/list-end';
import SectionNav from 'calypso/components/section-nav';
import NavItem from 'calypso/components/section-nav/item';
import NavTabs from 'calypso/components/section-nav/tabs';
import scrollTo from 'calypso/lib/scroll-to';
import withDimensions from 'calypso/lib/with-dimensions';
import ReaderMain from 'calypso/reader/components/reader-main';
import { useReaderView } from 'calypso/reader/components/view-menu/use-reader-view';
import { useCachedPost } from 'calypso/reader/data/post/cache';
import { withPostLikeActions } from 'calypso/reader/data/post/likes';
import { useSiteSubscriptions } from 'calypso/reader/data/site-subscriptions';
import {
	analyticsForStream,
	INITIAL_FETCH,
	normalizeStreamPage,
	PER_FETCH,
	useInfiniteStream,
} from 'calypso/reader/data/stream';
import { isOrderedByPublishDate } from 'calypso/reader/data/stream/build-query-params';
import { combineXPosts } from 'calypso/reader/data/stream/utils';
import { isLikeable } from 'calypso/reader/post/capabilities';
import { keysAreEqual, keyToString } from 'calypso/reader/post-key';
import { MAX_POSTS_FOR_LOGGED_OUT_USERS } from 'calypso/reader/reader.const';
import ReaderStreamLoginPrompt from 'calypso/reader/stream/login-prompt';
import UpdateNotice from 'calypso/reader/update-notice';
import { showSelectedPost, getStreamType } from 'calypso/reader/utils';
import XPostHelper from 'calypso/reader/xpost-helper';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { errorNotice } from 'calypso/state/notices/actions';
import { getBlockedSites } from 'calypso/state/reader/site-blocks/selectors';
import { viewStream } from 'calypso/state/reader-ui/actions';
import { resetCardExpansions } from 'calypso/state/reader-ui/card-expansions/actions';
import { getSelectedRecentFeedId } from 'calypso/state/reader-ui/sidebar/selectors';
import getCurrentLocaleSlug from 'calypso/state/selectors/get-current-locale-slug';
import getPrimarySiteId from 'calypso/state/selectors/get-primary-site-id';
import isNotificationsOpen from 'calypso/state/selectors/is-notifications-open';
import { ReaderPerformanceTrackerStop } from '../reader-performance-tracker';
import { CustomerCouncilBanner } from './customer-council-banner';
import EmptyContent from './empty';
import { StreamError } from './error';
import PostLifecycle from './post-lifecycle';
import PostPlaceholder from './post-placeholder';
import { useStreamPendingPosts } from './use-stream-pending-posts';
import { useStreamPostKeySelection } from './use-stream-post-key-selection';
import {
	getDistanceBetweenPrompts,
	getDistanceBetweenRecs,
	injectCustomBlock,
	injectPrompts,
	injectRecommendations,
	isCrossPostedComment,
	removeCrossPostedComments,
	startsNewDay,
} from './utils';
// minimal size for the two-column layout to show without cut off
// 64 is padding, 8 is margin
export const WIDE_DISPLAY_CUTOFF = 950 + 64 * 2 + 8 * 2;
const GUESSED_POST_HEIGHT = 360;
const GUESSED_HEADLINE_HEIGHT = 48;
const noop = () => {};
const pagesByKey = new Map();
const inputTags = [ 'INPUT', 'SELECT', 'TEXTAREA' ];

const useStreamRenderAnalytics = ( pages, streamKey ) => {
	const dispatch = useDispatch();
	const processedPages = React.useRef( new WeakSet() );
	const streamType = getStreamType( streamKey ?? '' );

	React.useEffect( () => {
		processedPages.current = new WeakSet();
	}, [ streamKey ] );

	React.useEffect( () => {
		if ( ! streamKey ) {
			return;
		}

		for ( const page of pages ) {
			if ( processedPages.current.has( page ) ) {
				continue;
			}
			processedPages.current.add( page );
			const { streamPosts } = normalizeStreamPage( page, streamType );
			if ( streamPosts.length > 0 ) {
				analyticsForStream( {
					streamKey,
					algorithm: page.algorithm,
					items: streamPosts,
				} ).forEach( ( action ) => dispatch( action ) );
			}
		}
	}, [ pages, streamKey, streamType, dispatch ] );
};

/**
 * Report stream errors to Tracks and show a notice to the user.
 */
const useStreamErrorReporting = ( error, streamKey ) => {
	const dispatch = useDispatch();
	const translate = useTranslate();

	React.useEffect( () => {
		if ( ! error ) {
			return;
		}

		recordTracksEvent( 'calypso_reader_stream_error', {
			stream_key: streamKey,
			path: window.location.pathname,
		} );

		if ( error.message ) {
			dispatch(
				errorNotice( translate( 'Stream error: %s', { args: error.message } ), { duration: 3000 } )
			);
		}
	}, [ error, streamKey, dispatch, translate ] );
};

class ReaderStream extends Component {
	static defaultProps = {
		className: '',
		forcePlaceholders: false,
		intro: null,
		isDiscoverStream: false,
		isMain: true,
		onUpdatesShown: noop,
		restoreScroll: true,
		showFollowButton: true,
		showFollowInHeader: false,
		suppressSiteNameLink: false,
		useCompactCards: false,
		isLoggedIn: false,
		wideLayout: false,
		showBylineSecondarySiteLink: true,
	};

	state = {
		selectedTab: 'posts',
	};

	isMounted = false;

	/**
	 * A mutation observer to watch whether the target exists
	 */
	observer = null;

	// We can use to keep track of whether we need to scroll to the selected post in the update
	// cycle.
	wasSelectedByOpeningPost = false;

	listRef = createRef();
	overlayRef = createRef();
	mountTimeout = null;

	handlePostsSelected = () => {
		this.setState( { selectedTab: 'posts' } );
	};
	handleSitesSelected = () => {
		this.setState( { selectedTab: 'sites' } );
	};

	componentDidUpdate( { selectedPostKey, streamKey, selectedFeedId } ) {
		// Fetch new page if selected feed or stream is changed.
		if ( selectedFeedId !== this.props.selectedFeedId ) {
			// `useInfiniteStream` is keyed by `feedId`, so the cache rotates
			// automatically — no manual purge needed. Selection lives under the
			// new `streamKey`'s entry, which starts empty.
			this.scrollFeedListToTop();
		} else if ( streamKey !== this.props.streamKey ) {
			this.props.resetCardExpansions();
			this.props.viewStream( this.props.streamKey, window.location.pathname );
		}

		if ( ! keysAreEqual( selectedPostKey, this.props.selectedPostKey ) ) {
			// Don't scroll to the post if it was clicked for selection. This causes the scroll to
			// propagate into the full post screen the first time you click select an item in the
			// reader, meaning the full post screen opens halfway scrolled down the post.
			if ( ! this.wasSelectedByOpeningPost ) {
				this.scrollToSelectedPost( true );
			}
			this.wasSelectedByOpeningPost = false;
			this.focusSelectedPost( this.props.selectedPostKey );
		}
	}
	tryAgain = () => {
		this.props.refetch();
	};

	focusSelectedPost = ( selectedPostKey ) => {
		if ( ! selectedPostKey ) {
			return;
		}

		// The selected post is the only card rendered with the `is-selected` class,
		// so query it from the list's DOM rather than holding a per-item ref.
		const listNode = this.listRef.current?.getDOMNode();
		const node = listNode?.querySelector( '.card.is-selected' );

		if ( node ) {
			const titleLink = node.querySelector( '.reader-post-card__title-link' );
			if ( ! titleLink && node.matches( '.is-stream-post, .reader-post-card.is-headline' ) ) {
				node.tabIndex = -1;
				node.focus();
			} else {
				// Skip anchors inside .user-avatar to avoid triggering hovercard.
				const firstLink = titleLink ?? node.querySelector( 'a:not(.user-avatar a)' );
				firstLink?.focus();
			}
		}
	};

	_popstate = () => {
		if (
			this.props.selectedPostKey &&
			window.history.scrollRestoration !== 'manual' &&
			this.props.restoreScroll
		) {
			this.scrollToSelectedPost( false );
		}
	};

	scrollToSelectedPost( animate ) {
		// Don't scroll when the selection is the very first item in the list:
		// the page is (or should be) already at the top, and pushing it past
		// the fixed header just to "show" item 0 looks like a glitch — the
		// user wasn't navigating away from item 0 in the first place.
		if ( this.props.selectedPostIndex === 0 ) {
			return;
		}
		const scrollContainer = this.state.listContext || window;
		const containerOffset = scrollContainer.getBoundingClientRect?.().top || 0;
		const headerOffset = -1 * this.props.fixedHeaderHeight || 0; // a fixed position header means we can't just scroll the element into view.
		const totalOffset = headerOffset - containerOffset - 20; // 20px of constant offset to ensure the post isnt cramped against the top container or header border.
		const selectedNode = this.listRef.current?.getDOMNode()?.querySelector( '.card.is-selected' );
		if ( selectedNode ) {
			selectedNode.focus();
			const scrollContainerPosition = scrollContainer.scrollTop;
			const boundingClientRect = selectedNode.getBoundingClientRect();
			const scrollY = parseInt(
				scrollContainerPosition + boundingClientRect.top + totalOffset,
				10
			);
			if ( animate ) {
				scrollTo( {
					x: 0,
					y: scrollY,
					duration: 200,
					container: scrollContainer,
				} );
			} else {
				scrollContainer.scrollTo( 0, scrollY );
			}
		}
	}

	componentDidMount() {
		const { streamKey } = this.props;
		this.props.resetCardExpansions();
		this.props.viewStream( streamKey, window.location.pathname );
		this.isMounted = true;

		window.addEventListener( 'popstate', this._popstate );
		if ( 'scrollRestoration' in window.history ) {
			window.history.scrollRestoration = 'manual';
		}

		if ( this.props.selectedPostKey ) {
			// Show an overlay while we are handling initial scroll and focus to prevent flashing
			// content.
			if ( this.overlayRef.current ) {
				this.overlayRef.current.classList.add( 'stream__init-overlay-enabled' );
			}
			this.mountTimeout = setTimeout( () => {
				if ( this.props.restoreScroll ) {
					this.scrollToSelectedPost( false );
					this.focusSelectedPost( this.props.selectedPostKey );
				}
				if ( this.overlayRef.current ) {
					this.overlayRef.current.classList.remove( 'stream__init-overlay-enabled' );
				}
			}, 100 );
		}

		document.addEventListener( 'keydown', this.handleKeydown, true );

		/**
		 * Observe the class list of the body element because the scroll container depends on it.
		 */
		this.observer = new window.MutationObserver( () => {
			if ( ! this.listRef.current ) {
				return;
			}

			const scrollContainer = this.getScrollContainer( this.listRef.current.getDOMNode() );
			if ( scrollContainer !== this.state.listContext ) {
				this.setState( {
					listContext: scrollContainer,
				} );
			}
		} );
		this.observer.observe( document.body, { attributeFilter: [ 'class' ] } );
	}

	componentWillUnmount() {
		window.removeEventListener( 'popstate', this._popstate );
		if ( 'scrollRestoration' in window.history ) {
			window.history.scrollRestoration = 'auto';
		}

		document.removeEventListener( 'keydown', this.handleKeydown, true );

		if ( this.observer ) {
			this.observer.disconnect();
		}

		if ( this.mountTimeout ) {
			clearTimeout( this.mountTimeout );
		}
	}

	handleKeydown = ( event ) => {
		if ( this.props.notificationsOpen || event.target.closest?.( '.stream-post__content' ) ) {
			return;
		}

		const tagName = ( event.target || event.srcElement ).tagName;
		if ( inputTags.includes( tagName ) || event.target.isContentEditable ) {
			return;
		}

		if ( event?.metaKey || event?.ctrlKey ) {
			// avoid conflicting with the command palette shortcut cmd+k
			return;
		}

		switch ( event.key ) {
			// Move selection down.
			case 'ArrowRight':
			case 'j': {
				return this.selectNextItem();
			}

			// Move selection up.
			case 'ArrowLeft':
			case 'k': {
				return this.selectPrevItem();
			}

			// Open selection.
			case 'Enter': {
				// Keep keyboard activation on the focused control.
				if ( event.target.closest( 'button' ) ) {
					return;
				}
				// A snapshot opens in a new tab, and so does its focused title link.
				if ( this.props.selectedPostKey?.snapshotId ) {
					event.preventDefault();
				} else if ( event.target.closest( 'a[href]' ) ) {
					return;
				}
				return this.handleOpenSelection();
			}

			// Open selection in a new tab.
			case 'v': {
				return this.handleOpenSelectionNewTab();
			}

			// Like selection.
			case 'l': {
				return this.toggleLikeOnSelectedPost();
			}
		}
	};

	handleOpenSelectionNewTab = () => {
		const { selectedPostKey } = this.props;
		if ( selectedPostKey ) {
			window.open( selectedPostKey.url, '_blank', 'noreferrer,noopener' );
		}
	};

	handleOpenSelection = () => {
		this.props.showSelectedPost( {
			store: this.props.streamKey,
			postKey: this.props.selectedPostKey,
		} );
	};

	toggleLikeOnSelectedPost = () => {
		const { selectedPost } = this.props;

		// only toggle a like on a x-post if we have the appropriate metadata,
		// and original post is full screen
		const xPostMetadata = XPostHelper.getXPostMetadata( selectedPost );
		if ( xPostMetadata?.postURL ) {
			return;
		}

		if ( isLikeable( selectedPost ) ) {
			this.toggleLikeAction();
		}
	};

	toggleLikeAction() {
		const { isLikePending, isUnlikePending, likedPost, selectedPost } = this.props;
		if ( likedPost === null ) {
			// unknown... ignore for now
			return;
		}

		if ( isLikePending || isUnlikePending ) {
			return;
		}

		const toggler = likedPost ? this.props.unlikePost : this.props.likePost;
		toggler( selectedPost.site_ID, selectedPost.ID, { source: 'reader' } );
	}

	getVisibleItemIndexes() {
		return (
			this.listRef.current &&
			this.listRef.current.getVisibleItemIndexes( { offsetTop: this.props.fixedHeaderHeight || 0 } )
		);
	}

	selectNextItem = () => {
		// note that we grab the items directly from the stream because we don't want the transformed
		// one with combined cards
		const { items } = this.props;

		// This should already be false but this is a safety.
		this.wasSelectedByOpeningPost = false;

		// If the currently selected item is too far away in scroll position to be rendered by the
		// infinite list, lets fall back to the magic selection functionality noted below.
		// Query the list's own DOM node: `listContext` is `false` when the stream scrolls
		// with the window, and `false?.querySelector` throws instead of short-circuiting.
		const selectedItem = this.listRef.current?.getDOMNode()?.querySelector( '.card.is-selected' );
		// do we have a selected item? if so, just move to the next one
		if ( this.props.selectedPostKey && selectedItem ) {
			this.props.selectNextPost();
			return;
		}

		const visibleIndexes = this.getVisibleItemIndexes();

		// This is slightly magical...
		// When a user tries to select the "next" item, we really want to select
		// the next item if and only if the currently selected item is at the top of the
		// screen. If the currently selected item is off screen, we'd rather select the item
		// at the top of the screen, rather than the strictly "next" item. This is so a user can
		// pick an item with the keyboard shortcuts, then scroll down a bit, then hit `next` again
		// and have it pick the item at the top of the screen, rather than the item we scrolled past
		if ( visibleIndexes && visibleIndexes.length > 0 ) {
			// default to the first item in the visible list. this item is likely off screen when the user
			// is scrolled down the page
			let index = visibleIndexes[ 0 ].index;

			// walk down the list of "visible" items, looking for the first item whose top extent is on screen
			for ( let i = 0; i < visibleIndexes.length; i++ ) {
				const visibleIndex = visibleIndexes[ i ];
				// skip items whose top are off screen, or synthetic blocks that aren't posts
				const item = items[ visibleIndex.index ];
				if ( visibleIndex.bounds.top > 0 && ! item.isRecommendationBlock && ! item.isCustomBlock ) {
					index = visibleIndex.index;
					break;
				}
			}

			const candidate = items[ index ];
			if ( keysAreEqual( candidate, this.props.selectedPostKey ) ) {
				this.props.selectNextPost();
			} else {
				this.props.selectPostKey( candidate );
			}
		}
	};

	selectPrevItem = () => {
		// note that we grab the items directly from the stream because we don't want the transformed
		// one with combined cards
		const { selectedPostKey, items } = this.props;

		// This should already be false but this is a safety.
		this.wasSelectedByOpeningPost = false;

		// unlike selectNextItem, we don't want any magic here. Just move back an item if the user
		// currently has a selected item. Otherwise do nothing.
		// We avoid the magic here because we expect users to enter the flow using next, not previous.
		if ( selectedPostKey ) {
			this.props.selectPreviousPost( items );
		}
	};

	getPageHandle = ( pageHandle, startDate ) => {
		if ( pageHandle ) {
			return pageHandle;
		} else if ( startDate ) {
			return { before: startDate };
		}
		return null;
	};

	fetchNextPage = ( options, props = this.props ) => {
		if ( this.isLoginPromptVisible() ) {
			return;
		}

		const { streamKey } = props;
		if ( options.triggeredByScroll ) {
			const pageId = pagesByKey.get( streamKey ) || 0;
			pagesByKey.set( streamKey, pageId + 1 );

			props.trackScrollPage( pageId );
		}
		props.fetchNextPage();
	};

	isLoginPromptVisible = () => {
		// Show login prompt for all logged out users after few posts.
		return ! this.props.isLoggedIn && this.props.items.length > MAX_POSTS_FOR_LOGGED_OUT_USERS;
	};

	showUpdates = () => {
		this.props.onUpdatesShown();
		this.props.consumePending();
		this.scrollFeedListToTop();
		const listNode = this.listRef.current?.getDOMNode?.();
		if ( listNode ) {
			listNode.tabIndex = -1;
			listNode.focus( { preventScroll: true } );
		}
	};

	scrollFeedListToTop = () => {
		if ( ! this.listRef.current ) {
			return;
		}

		this.listRef.current.scrollToTop();
	};

	renderLoadingPlaceholders = () => {
		const { items } = this.props;
		const count = items.length === 0 ? INITIAL_FETCH : PER_FETCH;

		return times( count, ( i ) => <PostPlaceholder key={ 'feed-post-placeholder-' + i } /> );
	};

	renderAppPromo = ( index ) => {
		const { isDiscoverStream } = this.props;
		// Only show it once in the 4th position.
		if ( index !== 3 ) {
			return;
		}

		return (
			isDiscoverStream && (
				<AppPromo
					iconSize={ 40 }
					campaign="calypso-reader-stream"
					title={ this.props.translate( 'Read on the go with the Jetpack Mobile App' ) }
					hasQRCode
					hasGetAppButton={ false }
				/>
			)
		);
	};

	renderDayHeading = ( index ) => {
		const { items, locale, streamKey } = this.props;
		if ( ! isOrderedByPublishDate( streamKey ) || ! startsNewDay( items, index ) ) {
			return null;
		}

		return (
			<h2 className="reader-stream__day">
				{ new Intl.DateTimeFormat( locale, { dateStyle: 'long' } ).format(
					new Date( items[ index ].date )
				) }
			</h2>
		);
	};

	getPostRef = ( postKey ) => {
		return keyToString( postKey );
	};

	renderPost = ( postKey, index, registerItemRef ) => {
		const { selectedPostKey, streamKey, primarySiteId } = this.props;
		const isSelected = !! ( selectedPostKey && keysAreEqual( selectedPostKey, postKey ) );

		const itemKey = this.getPostRef( postKey );
		const showPost = ( args ) => {
			// Ensure the post selected becomes the selected item. It may already be the selected
			// item through shortkeys, or not if using a mouse clicking flow. Setting the selected
			// item this way adds consistency to scroll position when coming back from the full post
			// view, as well as avoids conflict between our systems for preserving scroll position
			// and scrolling to selected posts when users use a mix of shortkeys and mouse clicks.
			if ( ! isSelected ) {
				this.props.selectPostKey( postKey );
				this.wasSelectedByOpeningPost = true;
			}
			this.props.showSelectedPost( {
				...args,
				postKey: postKey,
				streamKey,
			} );
		};

		const isCompactView = this.props.view === 'compact';
		const post = (
			<>
				<PostLifecycle
					itemRef={ isCompactView ? undefined : registerItemRef }
					isSelected={ isSelected }
					handleClick={ showPost }
					postKey={ postKey }
					suppressSiteNameLink={ this.props.suppressSiteNameLink }
					showFollowInHeader={ this.props.showFollowInHeader }
					isDiscoverStream={ this.props.isDiscoverStream }
					showSiteName={ this.props.showSiteNameOnCards }
					selectedPostKey={ undefined }
					followSource={ this.props.followSource }
					blockedSites={ this.props.blockedSites }
					streamKey={ streamKey }
					recsStreamKey={ this.props.recsStreamKey }
					showBylineSecondarySiteLink={ this.props.showBylineSecondarySiteLink }
					index={ index }
					compact={ this.props.useCompactCards }
					view={ this.props.view }
					siteId={ primarySiteId }
					showFollowButton={ this.props.showFollowButton }
					fixedHeaderHeight={ this.props.fixedHeaderHeight }
					inStreamBlock={ postKey.isCustomBlock ? this.props.inStreamBlock : undefined }
				/>
				{ index === 0 && <ReaderPerformanceTrackerStop /> }
			</>
		);

		if ( isCompactView ) {
			// The list measures one element per item, so the day's heading has to be inside it.
			return (
				<div key={ itemKey } ref={ registerItemRef }>
					{ this.renderDayHeading( index ) }
					{ post }
				</div>
			);
		}

		return (
			<Fragment key={ itemKey }>
				{ this.renderAppPromo( index ) }
				{ post }
			</Fragment>
		);
	};

	setListContext = ( component ) => {
		if ( ! component ) {
			return;
		}

		this.listRef.current = component;
		this.setState( {
			listContext: this.getScrollContainer( component.getDOMNode() ),
		} );
	};

	getScrollContainer = ( node ) => {
		// Leave it to the default scroll container if we cannot find it or its the root element.
		if ( ! node || node.ownerDocument === node.parentNode ) {
			return false;
		}

		// Return when overflow is defined to either auto or scroll.
		const { overflowY } = getComputedStyle( node );
		if ( /(auto|scroll)/.test( overflowY ) ) {
			return node;
		}

		// Continue traversing.
		return this.getScrollContainer( node.parentNode );
	};

	render() {
		const { translate, forcePlaceholders, lastPage, streamHeader, streamKey, selectedPostKey } =
			this.props;
		const wideDisplay = this.props.width > WIDE_DISPLAY_CUTOFF;
		const isReaderCouncilStream = false; // Disabling banner. Original condition: ( this.props.isDiscoverStream || this.props.streamKey === 'following' );
		let { items, isRequesting } = this.props;
		let body;
		let showingStream;

		// trick an infinite list to showing placeholders
		if ( forcePlaceholders ) {
			items = [];
			isRequesting = true;
		}

		const hasNoPosts =
			this.isMounted &&
			items.length === 0 &&
			! isRequesting &&
			! this.props.error &&
			// Compact hides some items, so an empty list may still have posts on its next page.
			( lastPage || this.props.view !== 'compact' );

		const streamType = getStreamType( streamKey );

		// TODO: `following` probably shouldn't be added as a class to every stream, but style selectors need
		// to be updated before we can remove it.
		let baseClassnames = clsx( 'following', this.props.className, {
			'reader-stream': ! this.props.useCompactCards,
			'is-view-compact': this.props.view === 'compact',
		} );
		const SidebarContent =
			typeof this.props.streamSidebar === 'function'
				? this.props.streamSidebar( wideDisplay, items )
				: null;

		if ( hasNoPosts ) {
			let emptyBody = this.props.emptyContent?.();
			if ( ! emptyBody && ! this.props.hideDefaultEmptyContentIfMissing ) {
				emptyBody = <EmptyContent />;
			}

			// In wide display with a sidebar, render the two-column layout so the sidebar
			// (with follow button, subscriber count, tags) remains visible for empty feeds.
			if ( wideDisplay && SidebarContent && streamType !== 'search' ) {
				body = (
					<div className="stream__two-column">
						<div className="reader__content">{ emptyBody }</div>
						<div className="stream__right-column">{ SidebarContent }</div>
					</div>
				);
				baseClassnames = clsx( 'is-two-columns', baseClassnames );
			} else {
				body = emptyBody;
			}
			showingStream = false;
		} else {
			/* eslint-disable wpcalypso/jsx-classname-namespace */
			const bodyContent = (
				<>
					<InfiniteList
						key={ this.props.streamKey }
						ref={ this.setListContext }
						layoutKey={ this.props.view }
						items={ items }
						// Avoid re-requests if the last page was already reached or if there was an error.
						lastPage={ lastPage || !! this.props.error }
						fetchingNextPage={ isRequesting }
						guessedItemHeight={
							this.props.view === 'compact' ? GUESSED_HEADLINE_HEIGHT : GUESSED_POST_HEIGHT
						}
						fetchNextPage={ this.fetchNextPage }
						getItemRef={ this.getPostRef }
						renderItem={ this.renderPost }
						renderLoadingPlaceholders={ this.renderLoadingPlaceholders }
						className="stream__list"
						context={ this.state.listContext }
						selectedItem={ selectedPostKey }
						restoreScroll={ this.props.restoreScroll }
					/>
				</>
			);

			// Exclude the sidebar layout for the search stream, since it's handled by `<SiteResults>`.
			if ( ! SidebarContent || streamType === 'search' ) {
				body = (
					<div className="reader__content">
						{ isReaderCouncilStream && <CustomerCouncilBanner translate={ translate } /> }
						{ bodyContent }
					</div>
				);
			} else if ( wideDisplay ) {
				body = (
					<div className="stream__two-column">
						<div className="reader__content">
							{ streamHeader?.() }
							{ isReaderCouncilStream && <CustomerCouncilBanner translate={ translate } /> }
							{ bodyContent }
						</div>
						<div className="stream__right-column">{ SidebarContent }</div>
					</div>
				);
				baseClassnames = clsx( 'is-two-columns', baseClassnames );
			} else {
				body = (
					<>
						{ streamHeader?.() }
						{ isReaderCouncilStream && (
							<div style={ { margin: '32px 16px 0' } }>
								<CustomerCouncilBanner translate={ translate } />
							</div>
						) }
						<div className="stream__container">
							<div className="stream__header">
								<SectionNav selectedText={ this.state.selectedTab }>
									<NavTabs label={ translate( 'Status' ) }>
										<NavItem
											key="posts"
											selected={ this.state.selectedTab === 'posts' }
											onClick={ this.handlePostsSelected }
										>
											{ translate( 'Posts' ) }
										</NavItem>
										<NavItem
											key="sites"
											selected={ this.state.selectedTab === 'sites' }
											onClick={ this.handleSitesSelected }
										>
											{ this.props.sidebarTabTitle || translate( 'Subscriptions' ) }
										</NavItem>
									</NavTabs>
								</SectionNav>
							</div>
							{ this.state.selectedTab === 'posts' && (
								<div className="reader__content">{ bodyContent }</div>
							) }
							{ this.state.selectedTab === 'sites' && (
								<div className="stream__right-column">{ SidebarContent }</div>
							) }
						</div>
					</>
				);
			}
			showingStream = true;
			/* eslint-enable wpcalypso/jsx-classname-namespace */
		}

		const TopLevel = this.props.isMain ? ReaderMain : 'div';

		// Only take over the panel when there is nothing to preserve. A failed
		// `fetchNextPage` still leaves every successfully loaded page in
		// `items`, and replacing them with an empty state throws away what the
		// user was reading.
		if ( this.props.error && ! items.length ) {
			body = <StreamError onTryAgain={ this.tryAgain } streamKey={ streamKey } />;
		}

		return (
			<TopLevel
				className={ baseClassnames }
				{ ...( this.props.isMain && { wideLayout: this.props.wideLayout } ) }
			>
				<div ref={ this.overlayRef } className="stream__init-overlay" />
				<UpdateNotice count={ this.props.pendingCount } onClick={ this.showUpdates } />
				{ this.props.children }
				{ showingStream && items.length ? this.props.intro?.() : null }
				{ body }
				{ showingStream && items.length && ! isRequesting ? <ListEnd /> : null }
				{ this.isLoginPromptVisible() && (
					<ReaderStreamLoginPrompt redirectPath={ window.location.pathname } />
				) }
			</TopLevel>
		);
	}
}

/**
 * Returns a modified stream key if necessary else returns the original stream key.
 * @returns {string} Stream key.
 */
function getStreamKey( state, streamKey ) {
	// For "following" stream, use a unique streamKey if a feed is selected. This prevent feed overwrites when rapid selections are made.
	const selectedFeedId = getSelectedRecentFeedId( state );
	const isFollowingFiltered = streamKey === 'following' && selectedFeedId;
	if ( isFollowingFiltered ) {
		return `following:feed-${ selectedFeedId }`;
	}

	return streamKey;
}

const withStreamPosts = ( WrappedComponent ) =>
	function StreamPostsContainer( props ) {
		const { view: selectedView } = useReaderView();
		// Previews of a feed keep their own small cards.
		const view = props.useCompactCards ? 'summary' : selectedView;
		const { count: followsCount } = useSiteSubscriptions();
		const streamPostsQuery = useInfiniteStream( {
			streamKey: props.streamKey,
			feedId: props.selectedFeedId,
			localeSlug: props.localeSlug,
			startDate: props.startDate,
			options: {
				enabled: ! props.forcePlaceholders,
			},
		} );

		const recsStreamPostsQuery = useInfiniteStream( {
			streamKey: props.recsStreamKey,
			localeSlug: props.localeSlug,
			options: {
				enabled: ! props.forcePlaceholders && streamPostsQuery.items.length > 0,
			},
		} );

		useStreamRenderAnalytics( streamPostsQuery.pages, props.streamKey );
		useStreamRenderAnalytics( recsStreamPostsQuery.pages, props.recsStreamKey );
		useStreamErrorReporting( streamPostsQuery.error, props.streamKey );

		// Compact rows are too brief to tell a comment from a post.
		const hideComments = view === 'compact';
		const { items: combinedItems, uncombinedItems } = streamPostsQuery;
		// Remove comments before combining, or a post combined into a comment would go with it.
		const streamItems = React.useMemo(
			() =>
				hideComments
					? combineXPosts( removeCrossPostedComments( uncombinedItems ) )
					: combinedItems,
			[ hideComments, combinedItems, uncombinedItems ]
		);

		// Depend on presence, not identity: the block is a JSX element and would
		// otherwise rebuild the item list on every parent render.
		const hasInStreamBlock = !! props.inStreamBlock;
		const items = React.useMemo( () => {
			const withRecommendations =
				props.recsStreamKey && recsStreamPostsQuery.items.length > 0
					? injectRecommendations(
							streamItems,
							recsStreamPostsQuery.items,
							getDistanceBetweenRecs( followsCount )
						)
					: streamItems;

			const withPrompts = injectPrompts(
				withRecommendations,
				getDistanceBetweenPrompts( followsCount )
			);

			return hasInStreamBlock
				? injectCustomBlock( withPrompts, props.inStreamBlockPosition ?? 0 )
				: withPrompts;
		}, [
			followsCount,
			hasInStreamBlock,
			props.inStreamBlockPosition,
			props.recsStreamKey,
			recsStreamPostsQuery.items,
			streamItems,
		] );

		const streamType = getStreamType( props.streamKey ?? '' );
		// `saved` only changes when the user saves or unsaves, which refetches it. A
		// poll would still hold a post the user just unsaved and offer it back as new.
		const shouldPoll =
			! [ 'search', 'custom_recs_posts_with_images', 'discover', 'saved' ].includes( streamType ) &&
			! props.forcePlaceholders;

		const {
			pendingCount,
			hasPendingPosts,
			consume: consumePendingPosts,
		} = useStreamPendingPosts( {
			streamKey: props.streamKey,
			feedId: props.selectedFeedId,
			localeSlug: props.localeSlug,
			startDate: props.startDate,
			shouldPoll,
			hideComments,
			items: streamPostsQuery.items,
		} );

		// Mark the infinite query stale (without refetching) the moment the
		// poll spots new posts. The user's current scroll position stays put;
		// the next time they navigate back to this stream the remount picks
		// up the fresh data.
		const { invalidate } = streamPostsQuery;
		React.useEffect( () => {
			if ( hasPendingPosts ) {
				invalidate();
			}
		}, [ hasPendingPosts, invalidate ] );

		// Click handler for `<UpdateNotice>`: prepend the already-polled head to
		// the rendered infinite stream and clear the poll cache. This keeps the
		// legacy "show updates" behavior without waiting on a second fetch.
		const consumePending = React.useCallback( () => {
			consumePendingPosts();
		}, [ consumePendingPosts ] );
		const { refetch } = streamPostsQuery;

		// Selection lives in the React Query cache (not Redux). The hook is
		// keyed by `[streamKey, localeSlug]`, so switching streams (including
		// `following:feed-X` ↔ `following:feed-Y`) naturally yields a fresh
		// `selectedPostKey`.
		const {
			selectedPostKey,
			selectedPostIndex,
			selectPostKey,
			selectNextPost,
			selectPreviousPost,
		} = useStreamPostKeySelection( {
			streamKey: props.streamKey,
			localeSlug: props.localeSlug,
			feedId: props.selectedFeedId,
			startDate: props.startDate,
			items: streamItems,
		} );

		// Otherwise the keyboard shortcuts would still act on a comment that isn't shown.
		// Cleared rather than ignored, so that changing the view back doesn't scroll to it.
		const isSelectionHidden = hideComments && isCrossPostedComment( selectedPostKey );
		React.useEffect( () => {
			if ( isSelectionHidden ) {
				selectPostKey( null );
			}
		}, [ isSelectionHidden, selectPostKey ] );

		// `<Stream>` reads the selected post body for keyboard actions from the
		// canonical Reader post cache, then uses the post likes query as the
		// source of truth for the current liked state.
		const canonicalSelectedPost = useCachedPost( selectedPostKey );
		const selectedPost = canonicalSelectedPost;
		const { postLikes } = usePostLikes( selectedPost?.site_ID, selectedPost?.ID );
		const likedPost = selectedPost ? ( postLikes?.iLike ?? Boolean( selectedPost.i_like ) ) : null;

		return (
			<WrappedComponent
				{ ...props }
				view={ view }
				items={ items }
				lastPage={ streamPostsQuery.lastPage }
				followsCount={ followsCount }
				isRequesting={
					streamPostsQuery.isLoading ||
					streamPostsQuery.isFetchingNextPage ||
					streamPostsQuery.isRefetching
				}
				error={ streamPostsQuery.error }
				refetch={ refetch }
				fetchNextPage={ streamPostsQuery.fetchNextPage }
				pendingCount={ pendingCount }
				consumePending={ consumePending }
				selectedPostKey={ selectedPostKey }
				selectedPostIndex={ selectedPostIndex }
				selectPostKey={ selectPostKey }
				selectNextPost={ selectNextPost }
				selectPreviousPost={ selectPreviousPost }
				selectedPost={ selectedPost }
				likedPost={ likedPost }
			/>
		);
	};

export default connect(
	( state, { streamKey: tempStreamKey } ) => {
		const streamKey = getStreamKey( state, tempStreamKey );
		const isLoggedIn = isUserLoggedIn( state );

		let localeSlug = getCurrentLocaleSlug( state );
		if ( isDefaultLocale( localeSlug ) ) {
			localeSlug = null;
		}

		return {
			blockedSites: getBlockedSites( state ),
			notificationsOpen: isNotificationsOpen( state ),
			streamKey,
			selectedFeedId: getSelectedRecentFeedId( state ),
			primarySiteId: getPrimarySiteId( state ),
			localeSlug,
			isLoggedIn,
		};
	},
	{
		resetCardExpansions,
		showSelectedPost,
		viewStream,
	}
)( localize( withDimensions( withStreamPosts( withPostLikeActions( ReaderStream ) ) ) ) );
