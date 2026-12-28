import { truncate } from '@automattic/js-utils';
import { Button, __experimentalHeading as Heading } from '@wordpress/components';
import { getScrollContainer } from '@wordpress/dom';
import { external, Icon } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import {
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ComponentProps,
	type ReactNode,
} from 'react';
import ReaderFeaturedVideo from 'calypso/blocks/reader-featured-video';
import StoryContent from 'calypso/blocks/reader-full-post/story-content';
import { SiteIcon } from 'calypso/blocks/site-icon';
import { decodeEntities } from 'calypso/lib/formatting';
import resizeImageUrl from 'calypso/lib/resize-image-url';
import { READER_COMPACT_POST_NO_EXCERPT_FEATURED_MAX_IMAGE_WIDTH } from 'calypso/reader/data/post/sizes';
import { useAuthorAvatar } from 'calypso/reader/data/user-profile/use-author-avatar';
import { hasContentMissingFromCard, isCardImageInContent, type CardPost } from './card-content';
import { FreshlyPressedBadge } from './freshly-pressed-badge';
import type { UserAvatarInfo } from 'calypso/blocks/user-avatar';

import './stream-post.scss';

export function StreamPostIcon( {
	author,
	...props
}: ComponentProps< typeof SiteIcon > & { author?: UserAvatarInfo } ) {
	const avatar = useAuthorAvatar( author );
	return <SiteIcon { ...props } iconUrl={ avatar } alt={ author?.name } />;
}

// How long the end of a post stays on screen before the post counts as read, so that scrolling past
// posts doesn't mark them all as read.
const READ_DELAY = 2000;

interface StreamPostProps {
	post: CardPost & {
		content_no_html?: string;
		short_excerpt?: string;
		use_excerpt?: boolean;
		is_reddit_post?: boolean;
	};
	children: ReactNode;
	freshlyPressedOn?: string;
	onExpand?: () => void;
	showFullPost?: boolean;
	onReadToEnd?: () => void;
	onPlay?: () => void;
	isPlaying?: boolean;
}

export function StreamPost( {
	post,
	children,
	freshlyPressedOn,
	onExpand,
	showFullPost = false,
	onReadToEnd,
	onPlay,
	isPlaying = false,
}: StreamPostProps ) {
	const translate = useTranslate();
	const [ isToggledOpen, setIsToggledOpen ] = useState( false );
	const [ failedImage, setFailedImage ] = useState< string >();
	const contentRef = useRef< HTMLDivElement >( null );
	const buttonRef = useRef< HTMLButtonElement >( null );
	const endRef = useRef< HTMLDivElement >( null );
	const onReadToEndRef = useRef( onReadToEnd );
	const initialTop = useRef< number | undefined >( undefined );
	const media = post.canonical_media;
	const summary = ( post.excerpt || decodeEntities( post.short_excerpt || '' ) )
		.replace( /\s*\[(?:…|\.\.\.)\]$/, '…' )
		.trim();
	const excerpt = truncate( summary, { length: 175, separator: /\s/, omission: '…' } );
	const isTextCut =
		summary !== excerpt ||
		excerpt.endsWith( '…' ) ||
		( post.content_no_html?.length ?? 0 ) > excerpt.length;
	const canExpand = useMemo(
		() =>
			! post.use_excerpt &&
			!! post.content &&
			post._state !== 'minimal' &&
			( isTextCut || hasContentMissingFromCard( post ) ),
		[ isTextCut, post ]
	);
	const expanded = showFullPost ? canExpand : isToggledOpen;
	const showImage = ! expanded || ! isCardImageInContent( post );
	const imageUrl =
		showImage && media?.mediaType === 'image' && media.src && media.src !== failedImage
			? resizeImageUrl( media.src, READER_COMPACT_POST_NO_EXCERPT_FEATURED_MAX_IMAGE_WIDTH, null )
			: null;
	const image = imageUrl && (
		<img
			src={ imageUrl }
			loading="lazy"
			width={ typeof media?.width === 'number' ? media.width : undefined }
			height={ typeof media?.height === 'number' ? media.height : undefined }
			alt={ ( typeof media?.alt === 'string' && media.alt ) || translate( 'Featured image' ) }
			onError={ () => setFailedImage( media?.src ) }
		/>
	);

	useLayoutEffect( () => {
		const content = contentRef.current;
		if ( ! content || initialTop.current === undefined ) {
			return;
		}
		if ( expanded ) {
			content.focus( { preventScroll: true } );
		} else {
			const container = getScrollContainer( content );
			if ( container ) {
				container.scrollTop += content.getBoundingClientRect().top - initialTop.current;
			}
			initialTop.current = undefined;
			buttonRef.current?.focus( { preventScroll: true } );
		}
	}, [ expanded ] );

	function toggleContent() {
		if ( ! expanded ) {
			initialTop.current = contentRef.current?.getBoundingClientRect().top;
			onExpand?.();
		}
		setIsToggledOpen( ! expanded );
	}

	useEffect( () => {
		onReadToEndRef.current = onReadToEnd;
	}, [ onReadToEnd ] );

	const canReadToEnd = showFullPost && ! post.use_excerpt && !! post.content;
	useEffect( () => {
		if ( ! canReadToEnd || ! endRef.current ) {
			return;
		}
		let timer: ReturnType< typeof setTimeout > | undefined;
		const observer = new IntersectionObserver( ( entries ) => {
			clearTimeout( timer );
			if ( entries[ entries.length - 1 ].isIntersecting ) {
				timer = setTimeout( () => {
					// Once per card, so a post that's marked as unread again stays that way.
					observer.disconnect();
					onReadToEndRef.current?.();
				}, READ_DELAY );
			}
		} );
		observer.observe( endRef.current );
		return () => {
			clearTimeout( timer );
			observer.disconnect();
		};
	}, [ canReadToEnd ] );

	const featuredImage =
		image &&
		( post.URL ? (
			<a
				className="stream-post__image"
				href={ post.URL }
				target="_blank"
				rel="external noopener noreferrer"
			>
				{ image }
			</a>
		) : (
			<div className="stream-post__image">{ image }</div>
		) );
	const showImageFirst = showFullPost && expanded;
	const hasToggle = canExpand && ! showFullPost;

	return (
		<div className="stream-post">
			{ freshlyPressedOn && <FreshlyPressedBadge displayedOn={ freshlyPressedOn } /> }
			{ post.title && (
				<Heading level={ 2 } className="stream-post__title" dir="auto">
					{ post.URL ? (
						<a
							className="reader-post-card__title-link"
							href={ post.URL }
							target="_blank"
							rel="external noopener noreferrer"
						>
							{ post.title }
						</a>
					) : (
						post.title
					) }
				</Heading>
			) }
			{ showImageFirst && featuredImage }
			<div ref={ contentRef } tabIndex={ expanded ? -1 : undefined } dir="auto">
				{ expanded && (
					<div
						className={ clsx(
							'stream-post__content ignore-click',
							post.site_ID && `blog-${ post.site_ID }`,
							post.feed_ID && `feed-${ post.feed_ID }`,
							{ 'is-reddit-post': post.is_reddit_post }
						) }
					>
						<StoryContent content={ post.content } />
					</div>
				) }
				{ ( ( ! expanded && excerpt ) || hasToggle || post.use_excerpt ) && (
					<p className="stream-post__excerpt">
						{ ! expanded && excerpt && <>{ excerpt } </> }
						{ post.use_excerpt && post.URL ? (
							<a
								className="stream-post__more"
								href={ post.URL }
								target="_blank"
								rel="external noopener noreferrer"
							>
								{ translate( 'Read on site' ) } <Icon icon={ external } size={ 14 } />
							</a>
						) : (
							hasToggle && (
								<Button
									__next40pxDefaultSize
									ref={ buttonRef }
									variant="link"
									className="stream-post__more ignore-click"
									aria-expanded={ expanded }
									onClick={ toggleContent }
								>
									{ expanded ? translate( 'Show less' ) : translate( 'Read more' ) }
								</Button>
							)
						) }
					</p>
				) }
			</div>
			{ ! showImageFirst && featuredImage }
			{ ! expanded && media?.mediaType === 'video' && (
				<ReaderFeaturedVideo
					{ ...media }
					videoEmbed={ media }
					href={ post.URL }
					onThumbnailClick={ onPlay }
					isExpanded={ isPlaying }
				/>
			) }
			{ canReadToEnd && <div ref={ endRef } /> }
			{ children }
		</div>
	);
}
