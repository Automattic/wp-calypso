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
import { PostFrame } from './post-frame';
import { getOriginalUrl, getPostPageUrl } from './reader-view-document';
import type { OmnibarNode } from '@automattic/omnibar';

import './style.scss';

/** The same page size as Recent, so both share cached pages. */
const PER_PAGE = 15;

/** Fetch more posts when this few are left, so there's always one to preload. */
const FETCH_MORE_THRESHOLD = 5;

export default function ReaderNext() {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const [ page, setPage ] = useState( 1 );
	const { items, pagination, isRequesting, error } = usePaginatedStream( {
		streamKey: 'recent',
		page,
		perPage: PER_PAGE,
	} );
	const [ currentKey, setCurrentKey ] = useState< string | null >( null );
	// The view picked in the bar, kept per site the posts are on, since one feed can link to many. Overrides the automatic one.
	const [ readerViewBySite, setReaderViewBySite ] = useState< Record< string, boolean > >( {} );

	// Recent may have cached later pages. Leave those out until this page reaches them,
	// or the pages in between would be skipped. Short pages are padded, hence the filter.
	const loadedItems = items
		.slice( 0, page * PER_PAGE )
		.filter( ( item ): item is StreamItem => ! isPaddingStreamItem( item ) );
	const cachedPosts = useCachedPosts( loadedItems );
	const entries = loadedItems.flatMap( ( item, index ) => {
		const key = keyToString( item );
		const post = cachedPosts[ index ];
		return key && post ? [ { key, post, siteKey: getHost( post.URL ) ?? key } ] : [];
	} );

	// Tracked by key, so posts published meanwhile don't change the one on screen.
	const currentIndex = Math.max(
		0,
		entries.findIndex( ( { key } ) => key === currentKey )
	);
	const current = entries[ currentIndex ];
	const upcoming = entries[ currentIndex + 1 ];

	const firstKey = entries[ 0 ]?.key;
	useEffect( () => {
		if ( currentKey === null && firstKey ) {
			setCurrentKey( firstKey );
		}
	}, [ currentKey, firstKey ] );

	const isRunningLow = entries.length - currentIndex <= FETCH_MORE_THRESHOLD;
	const hasMorePages = page < pagination.totalPages;
	useEffect( () => {
		if ( isRunningLow && hasMorePages && ! isRequesting && ! error ) {
			setPage( page + 1 );
		}
	}, [ isRunningLow, hasMorePages, isRequesting, error, page ] );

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
	if ( current ) {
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
				setCurrentKey( upcoming.key );
				dispatch(
					recordReaderTracksEvent(
						'calypso_reader_next_clicked',
						{ position: currentIndex + 1 },
						{ post: upcoming.post }
					)
				);
			},
		} );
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
		if ( isRequesting || loadedItems.length > 0 ) {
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
