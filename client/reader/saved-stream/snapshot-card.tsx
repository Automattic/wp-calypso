import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { BylineLayout } from 'calypso/blocks/reader-post-card/byline-layout';
import { HeadlinePost } from 'calypso/blocks/reader-post-card/headline-post';
import { StreamPost } from 'calypso/blocks/reader-post-card/stream-post';
import ReaderSaveButton from 'calypso/blocks/reader-save-button';
import { SaveMenuItem } from 'calypso/blocks/reader-save-button/save-menu-item';
import { useToggleSaved } from 'calypso/blocks/reader-save-button/use-toggle-saved';
import { SiteIcon } from 'calypso/blocks/site-icon';
import EllipsisMenu from 'calypso/components/ellipsis-menu';
import getEmbedMetadata from 'calypso/lib/get-video-id';
import { safeLink } from 'calypso/lib/post-normalizer/utils';
import type { ReaderView } from 'calypso/reader/components/view-menu/use-reader-view';
import type { Post } from 'calypso/reader/data/post';
import type { MouseEvent, Ref } from 'react';

import './snapshot-card.scss';

interface SavedSnapshotCardProps {
	post: Post;
	isSelected?: boolean;
	itemRef?: Ref< HTMLElement >;
	handleClick?: () => void;
	streamKey?: string;
	view?: ReaderView;
}

const YOUTUBE_VIDEO_ID = /^[\w-]{11}$/;

/**
 * The ID of the YouTube video at `url`, or `null` if it isn't one.
 */
function getYouTubeVideoId( url: string | undefined ) {
	const { service, id } = ( url && getEmbedMetadata( url ) ) || {};
	return service === 'youtube' && typeof id === 'string' && YOUTUBE_VIDEO_ID.test( id ) ? id : null;
}

/**
 * A saved YouTube video's player, which plays it in the card.
 */
function SavedYouTubeVideo( { videoId, title }: { videoId: string; title: string } ) {
	return (
		<div className="saved-snapshot-card__video">
			<iframe
				src={ `https://www.youtube-nocookie.com/embed/${ videoId }` }
				title={ title }
				allow="encrypted-media; picture-in-picture; web-share"
				allowFullScreen
				loading="lazy"
				// YouTube refuses to play an embed it gets no referrer for.
				referrerPolicy="strict-origin-when-cross-origin"
			/>
		</div>
	);
}

function useSavedDate( dateSaved: unknown ) {
	const translate = useTranslate();
	if ( typeof dateSaved !== 'string' || ! dateSaved ) {
		return null;
	}

	const date = new Date( dateSaved );
	if ( Number.isNaN( date.getTime() ) ) {
		return null;
	}

	return translate( 'Saved %(date)s', {
		args: {
			date: new Intl.DateTimeFormat( translate.localeSlug, { dateStyle: 'medium' } ).format( date ),
		},
		comment: 'When the user saved the page. %(date)s is a date, for example: Oct 31, 2026',
	} );
}

function SnapshotMenu( { post }: { post: Post } ) {
	const { saved, isDisabled, toggle } = useToggleSaved( post );
	return (
		<EllipsisMenu
			className="reader-post-options-menu__ellipsis-menu"
			popoverClassName="reader-post-options-menu__popover"
			position="top left"
		>
			<SaveMenuItem saved={ !! saved } onClick={ toggle } disabled={ isDisabled } />
		</EllipsisMenu>
	);
}

/**
 * A card for a saved snapshot: a page saved by URL, or a feed item that's since
 * been deleted. There's no Reader post or site behind it, so it only shows the
 * snapshot and opens the page in a new tab.
 */
export function SavedSnapshotCard( {
	post,
	isSelected,
	itemRef,
	handleClick,
	streamKey,
	view,
}: SavedSnapshotCardProps ) {
	const savedDate = useSavedDate( post.date_saved );
	const url = post.URL ? safeLink( post.URL ) : undefined;
	const siteUrl = typeof post.site_URL === 'string' ? safeLink( post.site_URL ) : undefined;
	const siteIcon = typeof post.site_icon_url === 'string' ? post.site_icon_url : undefined;
	const youTubeVideoId = getYouTubeVideoId( url );
	const image = ! youTubeVideoId && typeof post.featured_image === 'string' && post.featured_image;
	const authorName = post.author?.name !== post.site_name ? post.author?.name : undefined;
	const title = post.title || url;

	if ( view === 'compact' ) {
		return (
			<article
				ref={ itemRef }
				className={ clsx( 'card reader-post-card is-headline', { 'is-selected': isSelected } ) }
			>
				<HeadlinePost
					// Pages saved by URL often have no publish date.
					post={ { ...post, URL: url, date: String( post.date || post.date_saved || '' ) } }
					title={ title }
					streamKey={ streamKey }
					options={ <SnapshotMenu post={ post } /> }
				/>
			</article>
		);
	}

	const openPage = ( event: MouseEvent< HTMLElement > ) => {
		const target = event.target as HTMLElement;
		if ( target.closest( 'a, button' ) || window.getSelection?.()?.toString() ) {
			return;
		}
		handleClick?.();
	};

	return (
		// The title link is the keyboard and screen reader target; clicking the rest
		// of the card is a shortcut to it, like other Reader cards.
		// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
		<article
			ref={ itemRef }
			className={ clsx( 'card reader-post-card is-stream-post saved-snapshot-card', {
				'is-selected': isSelected,
			} ) }
			onClick={ openPage }
		>
			<BylineLayout
				icon={ <SiteIcon iconUrl={ siteIcon } size={ 40 } /> }
				site={
					post.site_name &&
					( siteUrl ? (
						<a
							className="reader-post-card__site reader-post-card__link"
							href={ siteUrl }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ post.site_name }
						</a>
					) : (
						<span className="reader-post-card__site reader-post-card__link">
							{ post.site_name }
						</span>
					) )
				}
			>
				{ !! authorName && (
					<span className="reader-post-card__byline-secondary-item">{ authorName }</span>
				) }
				{ savedDate && (
					<span className="reader-post-card__byline-secondary-item">{ savedDate }</span>
				) }
			</BylineLayout>
			<StreamPost
				post={ {
					URL: url,
					title,
					excerpt: post.excerpt,
					canonical_media: image ? { src: image, mediaType: 'image' } : undefined,
				} }
			>
				{ youTubeVideoId && <SavedYouTubeVideo videoId={ youTubeVideoId } title={ title || '' } /> }
				<ul className="reader-post-actions ignore-click">
					<li className="reader-post-actions__item">
						<ReaderSaveButton post={ post } iconSize={ 20 } />
					</li>
				</ul>
			</StreamPost>
		</article>
	);
}
