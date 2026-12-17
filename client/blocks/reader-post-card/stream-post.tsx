import { truncate } from '@automattic/js-utils';
import { Button, __experimentalHeading as Heading } from '@wordpress/components';
import { getScrollContainer } from '@wordpress/dom';
import { external, Icon } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import ReaderFeaturedVideo from 'calypso/blocks/reader-featured-video';
import ContentProcessor from 'calypso/blocks/reader-full-post/content-processor';
import { SiteIcon } from 'calypso/blocks/site-icon';
import { decodeEntities } from 'calypso/lib/formatting';
import { isFeaturedImageInContent } from 'calypso/lib/post-normalizer/utils';
import resizeImageUrl from 'calypso/lib/resize-image-url';
import { READER_COMPACT_POST_NO_EXCERPT_FEATURED_MAX_IMAGE_WIDTH } from 'calypso/reader/data/post/sizes';
import { useAuthorAvatar } from 'calypso/reader/data/user-profile/use-author-avatar';
import { FreshlyPressedBadge } from './freshly-pressed-badge';
import type { UserAvatarInfo } from 'calypso/blocks/user-avatar';
import type { Post } from 'calypso/reader/data/post';

import 'calypso/blocks/reader-full-post/style.scss';
import './stream-post.scss';

export function StreamPostIcon( {
	author,
	...props
}: ComponentProps< typeof SiteIcon > & { author?: UserAvatarInfo } ) {
	const avatar = useAuthorAvatar( author );
	return <SiteIcon { ...props } iconUrl={ avatar } alt={ author?.name } />;
}

interface StreamPostProps {
	post: Post & {
		content?: string;
		content_no_html?: string;
		short_excerpt?: string;
		use_excerpt?: boolean;
		content_images?: unknown[];
		featured_image?: string;
		post_thumbnail?: { URL?: string };
	};
	children: ReactNode;
	freshlyPressedOn?: string;
	onPlay?: () => void;
	isPlaying?: boolean;
}

export function StreamPost( {
	post,
	children,
	freshlyPressedOn,
	onPlay,
	isPlaying = false,
}: StreamPostProps ) {
	const translate = useTranslate();
	const [ expanded, setExpanded ] = useState( false );
	const [ failedImage, setFailedImage ] = useState< string >();
	const contentRef = useRef< HTMLDivElement >( null );
	const buttonRef = useRef< HTMLButtonElement >( null );
	const initialTop = useRef< number | undefined >( undefined );
	const media = post.canonical_media;
	const summary = ( post.excerpt || decodeEntities( post.short_excerpt || '' ) )
		.replace( /\s*\[(?:…|\.\.\.)\]$/, '…' )
		.trim();
	const excerpt = truncate( summary, { length: 175, separator: /\s/, omission: '…' } );
	const hasMore =
		summary !== excerpt ||
		excerpt.endsWith( '…' ) ||
		( post.content_no_html?.length ?? 0 ) > excerpt.length ||
		( post.content_images?.length ?? 0 ) > 1;
	const canExpand = ! post.use_excerpt && !! post.content && post._state !== 'minimal' && hasMore;
	const showImage = ! expanded || ( post.featured_image && ! isFeaturedImageInContent( post ) );
	const image =
		showImage && media?.mediaType === 'image' && media.src && media.src !== failedImage
			? resizeImageUrl( media.src, READER_COMPACT_POST_NO_EXCERPT_FEATURED_MAX_IMAGE_WIDTH, null )
			: null;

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
		}
		setExpanded( ! expanded );
	}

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
			<div ref={ contentRef } tabIndex={ expanded ? -1 : undefined } dir="auto">
				{ expanded && (
					<div className="stream-post__content ignore-click">
						<ContentProcessor content={ post.content } />
					</div>
				) }
				{ ( excerpt || canExpand || post.use_excerpt ) && (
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
							canExpand && (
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
			{ image && (
				<a
					className="stream-post__image"
					href={ post.URL }
					target="_blank"
					rel="noopener noreferrer"
				>
					<img
						src={ image }
						loading="lazy"
						width={ typeof media?.width === 'number' ? media.width : undefined }
						height={ typeof media?.height === 'number' ? media.height : undefined }
						alt={ ( typeof media?.alt === 'string' && media.alt ) || translate( 'Featured image' ) }
						onError={ () => setFailedImage( media?.src ) }
					/>
				</a>
			) }
			{ ! expanded && media?.mediaType === 'video' && (
				<ReaderFeaturedVideo
					{ ...media }
					videoEmbed={ media }
					href={ post.URL }
					onThumbnailClick={ onPlay }
					isExpanded={ isPlaying }
				/>
			) }
			{ children }
		</div>
	);
}
