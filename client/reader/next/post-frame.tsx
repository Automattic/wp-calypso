import { useTranslate } from 'i18n-calypso';
import { getHost, isLinkFeedPost } from './link-feeds';
import { getOriginalUrl, getReaderViewDocument } from './reader-view-document';
import type { Post } from 'calypso/reader/data/post/cache';

interface PostFrameProps {
	post: Post;
	isReaderView: boolean;
	isVisible: boolean;
}

/**
 * One post in an iframe: the original page, or the post's content in Reader view.
 * The preloaded post stays rendered but invisible, since a `display: none` iframe
 * has no size for its page to lay out in.
 */
export function PostFrame( { post, isReaderView, isVisible }: PostFrameProps ) {
	const translate = useTranslate();
	const title = String( post.title || translate( 'Untitled' ) );
	const props = {
		className: 'reader-next__frame',
		'aria-hidden': ! isVisible,
		tabIndex: isVisible ? undefined : -1,
	};

	const originalUrl = getOriginalUrl( post );
	if ( isReaderView || ! originalUrl ) {
		const host = getHost( originalUrl );
		const notice =
			host && isLinkFeedPost( post )
				? {
						text: String(
							translate( '%(site)s doesn’t allow its pages to be shown here.', {
								args: { site: host },
								comment: '%(site)s is a web address, for example: github.com',
							} )
						),
						linkText: translate( 'Open post' ),
					}
				: undefined;
		return (
			<iframe
				{ ...props }
				title={ title }
				key="reader-view"
				srcDoc={ getReaderViewDocument( post, notice ) }
				sandbox="allow-popups allow-popups-to-escape-sandbox"
			/>
		);
	}

	return (
		<iframe
			{ ...props }
			title={ title }
			key="original"
			src={ originalUrl }
			// No `allow-top-navigation`, so a page can't break out of the frame and take over the tab.
			sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
		/>
	);
}
