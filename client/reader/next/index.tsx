import page from '@automattic/calypso-router';
import { useQueries } from '@tanstack/react-query';
import { Spinner } from '@wordpress/components';
import {
	Icon,
	chevronRight,
	external,
	page as pageIcon,
	starEmpty,
	starFilled,
} from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import { usePostLikes } from 'calypso/components/data/post-likes';
import EmptyContent from 'calypso/components/empty-content';
import { useSetOmnibarExtraNodes } from 'calypso/layout/masterbar/omnibar-extra-nodes';
import { usePost } from 'calypso/reader/data/post';
import { useCachedPosts } from 'calypso/reader/data/post/cache';
import { usePostLikeActions } from 'calypso/reader/data/post/likes';
import {
	isPaddingStreamItem,
	usePaginatedStream,
	type StreamItem,
} from 'calypso/reader/data/stream';
import { isLikeable } from 'calypso/reader/post/capabilities';
import { keyToString } from 'calypso/reader/post-key';
import FollowingEmptyContent from 'calypso/reader/stream/empty';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { canLoadInFrame } from './can-load-in-frame';
import { getHost, isLinkFeedPost } from './link-feeds';
import { getPostPath } from './paths';
import { PostFrame } from './post-frame';
import { getOriginalUrl, getPostPageUrl } from './reader-view-document';
import { isSeen, useMarkSeenOnView } from './seen';
import type { ReadPostKey } from '@automattic/api-core';
import type { OmnibarNode } from '@automattic/omnibar';

import './style.scss';

/** The same page size as Recent, so both share cached pages. */
const PER_PAGE = 15;

/** Fetch more posts when this few are left, so there's always one to preload. */
const FETCH_MORE_THRESHOLD = 5;

/** Stop looking for unread posts after this many read ones in a row. */
const MAX_SEEN_IN_A_ROW = 150;

interface ReaderNextProps {
	/** The post in the address. Without one, the first unread post in Recent opens. */
	postKey?: ReadPostKey;
}

export default function ReaderNext( { postKey }: ReaderNextProps ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const [ pageNumber, setPageNumber ] = useState( 1 );
	const { items, pagination, isRequesting, error } = usePaginatedStream( {
		streamKey: 'recent',
		page: pageNumber,
		perPage: PER_PAGE,
	} );
	// The view picked in the bar, kept per site the posts are on, since one feed can link to many. Overrides the automatic one.
	const [ readerViewBySite, setReaderViewBySite ] = useState< Record< string, boolean > >( {} );

	// Recent may have cached later pages. Leave those out until this page reaches them,
	// or the pages in between would be skipped. Short pages are padded, hence the filter.
	const loadedItems = items
		.slice( 0, pageNumber * PER_PAGE )
		.filter( ( item ): item is StreamItem => ! isPaddingStreamItem( item ) );
	const cachedPosts = useCachedPosts( loadedItems );
	const entries = loadedItems.flatMap( ( item, index ) => {
		const key = keyToString( item );
		const post = cachedPosts[ index ];
		const path = getPostPath( item );
		return key && path && post ? [ { key, path, post, siteKey: getHost( post.URL ) ?? key } ] : [];
	} );

	// The post in the address may not be in the feed: the link can come from someone who
	// follows other sites, or the post can be on a page that isn't loaded yet.
	const { data: linkedPost } = usePost( postKey );
	const currentKey = postKey
		? keyToString( postKey )
		: entries.find( ( { post } ) => ! isSeen( post ) )?.key;
	const feedIndex = entries.findIndex( ( { key } ) => key === currentKey );
	const linkedEntry =
		postKey && currentKey && linkedPost && ! linkedPost.is_error
			? {
					key: currentKey,
					path: getPostPath( postKey ),
					post: linkedPost,
					siteKey: getHost( linkedPost.URL ) ?? currentKey,
				}
			: undefined;
	const current = entries[ feedIndex ] ?? linkedEntry;
	// For a post outside the feed, that's the first unread one in the feed.
	const unreadAhead = entries.slice( feedIndex + 1 ).filter( ( { post } ) => ! isSeen( post ) );
	const upcoming: ( typeof unreadAhead )[ number ] | undefined = unreadAhead[ 0 ];

	// Not before the post is in the address, or the first unread post would change meanwhile.
	useMarkSeenOnView( postKey ? current?.post : undefined );

	const firstPath = postKey ? undefined : current?.path;
	useEffect( () => {
		if ( firstPath ) {
			// Replaced, or going back from the first post would open it again.
			page.replace( firstPath );
		}
	}, [ firstPath ] );

	const lastUnread = unreadAhead.at( -1 );
	const seenInARow =
		entries.length - 1 - ( lastUnread ? entries.indexOf( lastUnread ) : feedIndex );
	const shouldLoadMore =
		unreadAhead.length < FETCH_MORE_THRESHOLD &&
		seenInARow < MAX_SEEN_IN_A_ROW &&
		pageNumber < pagination.totalPages &&
		! error;
	useEffect( () => {
		if ( shouldLoadMore && ! isRequesting ) {
			setPageNumber( pageNumber + 1 );
		}
	}, [ shouldLoadMore, isRequesting, pageNumber ] );

	const canSwitchView = current
		? getOriginalUrl( current.post ) !== null && ! isLinkFeedPost( current.post )
		: false;
	const frames = [ current, upcoming ].filter( ( entry ) => entry !== undefined );
	const frameChecks = useQueries( {
		queries: frames.map( ( { post } ) => {
			const url = getOriginalUrl( post );
			return {
				queryKey: [ 'read', 'can-load-in-frame', url ],
				queryFn: () => canLoadInFrame( url ?? '' ),
				enabled: url !== null,
				staleTime: Infinity,
				meta: { persist: false },
			};
		} ),
	} );
	const isReaderView = ( index: number ) => {
		const entry = frames[ index ];
		const isRefused = frameChecks[ index ]?.data === false;
		// The picked view is for the site's own posts, not for links to it.
		if ( ! entry || isLinkFeedPost( entry.post ) ) {
			return isRefused;
		}
		return readerViewBySite[ entry.siteKey ] ?? isRefused;
	};
	const isCurrentReaderView = isReaderView( 0 );

	const postPageUrl = current ? getPostPageUrl( current.post ) : null;

	const canLike = current ? isLikeable( current.post ) : false;
	const siteId = canLike ? Number( current.post.site_ID ) : null;
	const postId = canLike ? Number( current.post.ID ) : null;
	const { iLike } = usePostLikes( siteId, postId );
	const { like, unlike, isLikePending, isUnlikePending } = usePostLikeActions();
	const isLikeBusy = isLikePending || isUnlikePending;

	const nodes: OmnibarNode[] = [];
	if ( current || upcoming ) {
		nodes.push( {
			id: 'reader-next-next',
			title: translate( 'Next' ),
			className: 'reader-next__next-button',
			icon: <Icon icon={ chevronRight } />,
			disabled: ! upcoming,
			onClick: () => {
				if ( ! upcoming ) {
					return;
				}
				page( upcoming.path );
				dispatch(
					recordReaderTracksEvent(
						'calypso_reader_next_clicked',
						{ position: entries.indexOf( upcoming ) },
						{ post: upcoming.post }
					)
				);
			},
		} );
	}
	if ( current ) {
		if ( postPageUrl ) {
			nodes.push( {
				id: 'reader-next-open',
				title: translate( 'Open post' ),
				tooltip: translate( 'Open the post in a new tab' ),
				icon: <Icon icon={ external } />,
				href: postPageUrl,
				target: '_blank',
				rel: 'noopener noreferrer',
				onClick: () => {
					dispatch(
						recordReaderTracksEvent(
							'calypso_reader_next_open_post_clicked',
							{ view: isCurrentReaderView ? 'reader' : 'original' },
							{ post: current.post }
						)
					);
				},
			} );
		}
		if ( canSwitchView ) {
			nodes.push( {
				id: 'reader-next-view',
				title: isCurrentReaderView ? translate( 'Original' ) : translate( 'Reader view' ),
				icon: <Icon icon={ pageIcon } />,
				onClick: () => {
					setReaderViewBySite( ( views ) => ( {
						...views,
						[ current.siteKey ]: ! isCurrentReaderView,
					} ) );
					dispatch(
						recordReaderTracksEvent(
							'calypso_reader_next_view_switched',
							{ view: isCurrentReaderView ? 'original' : 'reader' },
							{ post: current.post }
						)
					);
				},
			} );
		}
		if ( siteId && postId ) {
			nodes.push( {
				id: 'reader-next-like',
				title: iLike ? translate( 'Liked' ) : translate( 'Like' ),
				icon: <Icon icon={ iLike ? starFilled : starEmpty } />,
				onClick: () => {
					if ( isLikeBusy ) {
						return;
					}
					const toggleLike = iLike ? unlike : like;
					toggleLike( siteId, postId, { source: 'reader' } );
					dispatch(
						recordReaderTracksEvent(
							iLike ? 'calypso_reader_article_unliked' : 'calypso_reader_article_liked',
							{ context: 'next' },
							{ post: current.post }
						)
					);
				},
			} );
		}
	}
	useSetOmnibarExtraNodes( nodes );

	if ( ! current ) {
		if ( linkedPost?.is_error ) {
			return (
				<div className="reader-next is-message">
					<EmptyContent
						title={ translate( 'Couldn’t load this post.' ) }
						line={ translate( 'It may have been deleted, or you may not have access to it.' ) }
					/>
				</div>
			);
		}
		const isSyncing = loadedItems.length > 0 && entries.length === 0;
		if ( postKey || isRequesting || shouldLoadMore || isSyncing ) {
			return (
				<div className="reader-next is-message">
					<Spinner />
				</div>
			);
		}
		if ( error ) {
			return (
				<div className="reader-next is-message">
					<EmptyContent
						title={ translate( 'Couldn’t load your posts.' ) }
						line={ translate( 'Check your connection and reload the page.' ) }
					/>
				</div>
			);
		}
		if ( entries.length > 0 ) {
			return (
				<div className="reader-next is-message">
					<EmptyContent
						title={ translate( 'You’re all caught up.' ) }
						line={ translate( 'New posts from the sites you follow will show up here.' ) }
						action={ translate( 'Go to Recent' ) }
						actionURL="/reader"
					/>
				</div>
			);
		}
		return (
			<div className="reader-next is-message">
				<FollowingEmptyContent view="recent" />
			</div>
		);
	}

	return (
		<div className="reader-next">
			{ frames.map( ( entry, index ) => (
				<PostFrame
					key={ entry.key }
					post={ entry.post }
					isReaderView={ isReaderView( index ) }
					// Wait for the check, so a refused page's error never shows.
					isVisible={ entry === current && ! frameChecks[ index ].isLoading }
				/>
			) ) }
		</div>
	);
}
