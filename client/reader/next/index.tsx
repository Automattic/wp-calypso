import page from '@automattic/calypso-router';
import { useQueries, type QueryFunctionContext } from '@tanstack/react-query';
import { Spinner } from '@wordpress/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import EmptyContent from 'calypso/components/empty-content';
import { useSite } from 'calypso/reader/data/site';
import { markPostSeen } from 'calypso/reader/mark-post-seen';
import FollowingEmptyContent from 'calypso/reader/stream/empty';
import { getPostTitleFallback } from 'calypso/reader/utils';
import { useDispatch } from 'calypso/state';
import { recordReaderTracksEvent } from 'calypso/state/reader/analytics/actions';
import { ActionBar } from './action-bar';
import { canLoadInFrame } from './can-load-in-frame';
import { getHost, isLinkFeedPost } from './link-feeds';
import { getOriginalUrl, getSandbox } from './original-url';
import { ReaderView } from './reader-view';
import { useMarkSeenOnView } from './seen';
import { useNextPosts } from './use-next-posts';
import type { ReadPostKey } from '@automattic/api-core';

import './style.scss';

interface ReaderNextProps {
	/** The post in the address. Without one, the first unread post in Recent opens. */
	postKey?: ReadPostKey;
}

export default function ReaderNext( { postKey }: ReaderNextProps ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { current, firstPath, upcoming, upcomingEntry, isUnavailable, isLoading, hasPosts, error } =
		useNextPosts( postKey );
	// The view picked in the bar, kept per site the posts are on, since one feed can link to many. Overrides the automatic one.
	const [ readerViewBySite, setReaderViewBySite ] = useState< Record< string, boolean > >( {} );

	useEffect( () => {
		if ( firstPath ) {
			// Replaced, or going back from the first post would open it again.
			page.replace( firstPath );
		}
	}, [ firstPath ] );

	const posts = [ current, upcoming ]
		.filter( ( entry ) => entry !== undefined )
		.map( ( entry ) => {
			const { key, post } = entry;
			const url = getOriginalUrl( post );
			const siteKey = getHost( post.URL ) ?? key;
			// The picked view is for the site's own posts, not for links to it.
			const canSwitchView = url !== null && ! isLinkFeedPost( post );
			const pickedView = canSwitchView ? readerViewBySite[ siteKey ] : undefined;
			return { ...entry, url, siteKey, canSwitchView, pickedView };
		} );
	const frameChecks = useQueries( {
		queries: posts.map( ( { url, pickedView } ) => ( {
			queryKey: [ 'read', 'can-load-in-frame', url ],
			queryFn: ( { client, queryKey }: QueryFunctionContext ) =>
				canLoadInFrame( url ?? '', () => client.setQueryData( queryKey, false ) ),
			// Picking the original doesn't skip this: it also tells what the page may do.
			enabled: url !== null && pickedView !== true,
			staleTime: Infinity,
			meta: { persist: false },
		} ) ),
	} );
	const frames = posts.map( ( entry, index ) => {
		const { data: canLoad, isLoading: isChecking } = frameChecks[ index ];
		return {
			...entry,
			canLoad,
			isReaderView: entry.url === null || ( entry.pickedView ?? canLoad === false ),
			// Wait for the check, so a refused page's error never shows.
			isChecking,
		};
	} );
	const currentFrame = current ? frames[ 0 ] : undefined;
	const isReaderView = currentFrame?.isReaderView ?? false;

	const scrollerRef = useRef< HTMLDivElement >( null );
	useEffect( () => {
		scrollerRef.current?.scrollTo?.( 0, 0 );
	}, [ current?.key, isReaderView ] );

	// Not before the post is in the address, or the first unread post would change meanwhile.
	const markSeen = useMarkSeenOnView( postKey ? current?.feedPost : undefined );

	const { site } = useSite( current?.post.is_external ? undefined : current?.post.site_ID );
	// Jetpack sites count views of the original page themselves.
	const isViewUncounted =
		currentFrame && ! currentFrame.isChecking && ( isReaderView || ! site?.is_jetpack );
	useEffect( () => {
		if ( isViewUncounted && site ) {
			markPostSeen( current?.post, site );
		}
	}, [ isViewUncounted, site, current?.post ] );

	const handleOpenPost = () => {
		dispatch(
			recordReaderTracksEvent(
				'calypso_reader_next_open_post_clicked',
				{ view: isReaderView ? 'reader' : 'original' },
				{ post: current?.post }
			)
		);
	};
	const handleSwitchView = () => {
		if ( ! currentFrame ) {
			return;
		}
		setReaderViewBySite( ( views ) => ( { ...views, [ currentFrame.siteKey ]: ! isReaderView } ) );
		dispatch(
			recordReaderTracksEvent(
				'calypso_reader_next_view_switched',
				{ view: isReaderView ? 'original' : 'reader' },
				{ post: currentFrame.post }
			)
		);
	};

	const renderMessage = () => {
		if ( isUnavailable ) {
			return (
				<EmptyContent
					title={ translate( 'Couldn’t load this post.' ) }
					line={ translate( 'It may have been deleted, or you may not have access to it.' ) }
				/>
			);
		}
		if ( isLoading ) {
			return <Spinner />;
		}
		if ( error ) {
			return (
				<EmptyContent
					title={ translate( 'Couldn’t load your posts.' ) }
					line={ translate( 'Check your connection and reload the page.' ) }
				/>
			);
		}
		if ( hasPosts ) {
			return (
				<EmptyContent
					title={ translate( 'You’re all caught up.' ) }
					line={ translate( 'New posts from the sites you follow will show up here.' ) }
					action={ translate( 'Go to Recent' ) }
					actionURL="/reader"
				/>
			);
		}
		return <FollowingEmptyContent view="recent" />;
	};

	return (
		<div className="reader-next" ref={ scrollerRef }>
			<div
				className={ clsx( 'reader-next__canvas', {
					'is-original': currentFrame && ! isReaderView,
				} ) }
			>
				{ /* First, so that the keyboard reaches it without going through the whole post. */ }
				<ActionBar
					current={ current }
					upcomingEntry={ upcomingEntry }
					isReaderView={ isReaderView }
					onSwitchView={ currentFrame?.canSwitchView ? handleSwitchView : undefined }
					onOpenPost={ handleOpenPost }
					onMarkSeen={ markSeen }
				/>
				{ ( ! currentFrame || currentFrame.isChecking ) && (
					<div className="reader-next__message">
						{ currentFrame ? <Spinner /> : renderMessage() }
					</div>
				) }
				{ frames.map( ( frame ) => {
					// The preloaded post stays rendered but invisible, since a `display: none`
					// iframe has no size for its page to lay out in.
					const isVisible = frame === currentFrame && ! frame.isChecking;
					if ( ! frame.isReaderView && frame.isChecking ) {
						return null;
					}
					return frame.isReaderView ? (
						<ReaderView
							key={ frame.key }
							post={ frame.post }
							isVisible={ isVisible }
							onOpenPost={ handleOpenPost }
						/>
					) : (
						<iframe
							key={ frame.key }
							className="reader-next__frame"
							title={ getPostTitleFallback(
								{
									title: frame.post.title ?? '',
									excerpt: String( frame.post.excerpt ?? '' ),
									content: String( frame.post.content ?? '' ),
								},
								translate( 'Untitled' )
							) }
							aria-hidden={ ! isVisible }
							tabIndex={ isVisible ? undefined : -1 }
							src={ frame.url ?? undefined }
							sandbox={ getSandbox( frame.canLoad === true ) }
							// Starts the page without any cookies or storage, where supported.
							{ ...{ credentialless: '' } }
						/>
					);
				} ) }
			</div>
		</div>
	);
}
