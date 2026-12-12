import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import ReaderFullPostContent from 'calypso/blocks/reader-full-post/content';
import ReaderFullPostHeader from 'calypso/blocks/reader-full-post/header';
import TagsList from 'calypso/blocks/reader-post-card/tags-list';
import ReaderMain from 'calypso/reader/components/reader-main';
import { useSite } from 'calypso/reader/data/site';
import { getSiteName, type ReaderPost } from 'calypso/reader/get-helpers';
import { getHost, isLinkFeedPost } from './link-feeds';
import type { Post } from 'calypso/reader/data/post/cache';

import 'calypso/blocks/reader-full-post/style.scss';

interface ReaderViewProps {
	post: Post;
	isVisible: boolean;
	onOpenPost: () => void;
}

/**
 * The post as the Reader's full post shows it, without the full post's own controls:
 * this page has those in its floating bar.
 */
export function ReaderView( { post, isVisible, onOpenPost }: ReaderViewProps ) {
	const translate = useTranslate();
	const { site } = useSite( post.is_external ? undefined : post.site_ID );
	const siteName = getSiteName( { site, post: post as Partial< ReaderPost > } );
	const host = isLinkFeedPost( post ) ? getHost( post.URL ) : null;

	return (
		<div className="reader-next__reader-view" aria-hidden={ ! isVisible }>
			<ReaderMain
				className={ clsx( 'reader-full-post', {
					'is-reddit-post': post.is_reddit_post,
					[ `blog-${ post.site_ID }` ]: post.site_ID,
					[ `feed-${ post.feed_ID }` ]: post.feed_ID,
				} ) }
			>
				<div className="reader-full-post__content">
					<article className="reader-full-post__story">
						<ReaderFullPostHeader
							post={ post }
							author={ post.author }
							siteName={ siteName }
							followCount={ site?.subscribers_count }
							feedId={ Number( post.feed_ID ) }
							siteId={ Number( post.site_ID ) }
							tags={ <TagsList post={ post } tagsToShow={ 5 } /> }
						/>
						{ host && (
							<div className="reader-next__notice">
								<p>
									{ translate( '%(site)s can’t be shown here.', {
										args: { site: host },
										comment: '%(site)s is a web address, for example: github.com',
									} ) }
								</p>
								<Button
									__next40pxDefaultSize
									variant="primary"
									href={ post.URL }
									target="_blank"
									rel="noopener noreferrer"
									onClick={ onOpenPost }
								>
									{ translate( 'Open post' ) }
								</Button>
							</div>
						) }
						<ReaderFullPostContent post={ post } siteName={ siteName } />
					</article>
				</div>
			</ReaderMain>
		</div>
	);
}
