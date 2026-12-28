import { truncate } from '@automattic/js-utils';
import { useTranslate } from 'i18n-calypso';
import ReaderAuthorLink from 'calypso/blocks/reader-author-link';
import ReaderSiteStreamLink from 'calypso/blocks/reader-site-stream-link';
import { getBylineNames, getSiteName } from 'calypso/reader/get-helpers';
import { isAuthorNameBlocked } from 'calypso/reader/lib/author-name-blocklist';
import { getStreamUrl } from 'calypso/reader/route';
import UnreadIndicator from './unread-indicator';
import type { CardPost } from './card-content';
import type { ReaderFeed, ReaderPost, ReaderSite } from 'calypso/reader/get-helpers';
import type { TrackPostData } from 'calypso/state/reader/analytics/types';
import type { ReactNode } from 'react';

import './headline-post.scss';

export function HeadlineTime( { date }: { date?: string } ) {
	const translate = useTranslate();
	const time = date ? new Date( date ) : undefined;
	const isValid = time && ! Number.isNaN( time.getTime() );

	return (
		<span className="headline-post__time">
			{ isValid && (
				<time dateTime={ date }>
					{ new Intl.DateTimeFormat( translate.localeSlug, { timeStyle: 'short' } ).format( time ) }
				</time>
			) }
		</span>
	);
}

interface HeadlinePostProps {
	post: CardPost;
	site?: Partial< ReaderSite > & { ID?: number };
	feed?: Partial< ReaderFeed > & { feed_ID?: number };
	title?: string;
	isUnread?: boolean;
	options: ReactNode;
}

/**
 * A post as a single line of text: its time, author, site and title.
 */
export function HeadlinePost( { post, site, feed, title, isUnread, options }: HeadlinePostProps ) {
	const translate = useTranslate();
	const feedId = feed?.feed_ID ?? post.feed_ID;
	const siteId = site?.ID;
	const { author } = post;
	const { showAuthor, siteLabel } = getBylineNames( {
		author,
		siteName: getSiteName( { site, feed, post: post as Partial< ReaderPost > } ),
		siteUrl: typeof post.site_URL === 'string' ? post.site_URL : undefined,
	} );
	const headline =
		title ||
		truncate( post.excerpt ?? '', { length: 140, separator: /\s/, omission: '…' } ) ||
		`(${ translate( 'no title' ) })`;

	return (
		<div className="headline-post">
			{ isUnread && <UnreadIndicator /> }
			<HeadlineTime date={ post.date } />
			<div className="headline-post__text" dir="auto">
				<span className="headline-post__source">
					{ showAuthor && author?.name && ! isAuthorNameBlocked( author.name ) && (
						<span className="headline-post__author">
							<ReaderAuthorLink
								author={ author }
								siteUrl={ getStreamUrl( feedId, siteId ) }
								post={ post as Partial< TrackPostData > as TrackPostData }
							>
								{ author.name }
							</ReaderAuthorLink>
							{ ' / ' }
						</span>
					) }
					{ siteLabel && (
						<>
							<ReaderSiteStreamLink feedId={ feedId } siteId={ siteId } post={ post }>
								{ siteLabel }
							</ReaderSiteStreamLink>
							{ ': ' }
						</>
					) }
				</span>
				<h3 className="headline-post__title">
					{ post.URL ? (
						<a
							className="reader-post-card__title-link"
							href={ post.URL }
							target="_blank"
							rel="external noopener noreferrer"
						>
							{ headline }
						</a>
					) : (
						headline
					) }
				</h3>
			</div>
			<div className="headline-post__options">{ options }</div>
		</div>
	);
}
