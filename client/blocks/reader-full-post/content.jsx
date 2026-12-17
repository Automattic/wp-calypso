import { EmbedContainer } from '@automattic/components';
import PropTypes from 'prop-types';
import { useEffect, useRef } from 'react';
import AutoDirection from 'calypso/components/auto-direction';
import PostExcerpt from 'calypso/components/post-excerpt';
import readerContentWidth from 'calypso/reader/lib/content-width';
import PostExcerptLink from 'calypso/reader/post-excerpt-link';
import ContentProcessor from './content-processor';
import ReaderFullPostFeaturedImage from './featured-image';
import ReaderFullPostContentPlaceholder from './placeholders/content';
import WPiFrameResize from './wp-iframe-resize';

/**
 * The featured image and the content, or the excerpt, of a full post.
 */
export default function ReaderFullPostContent( { post, siteName } ) {
	const contentRef = useRef( null );
	const isLoading = post._state === 'pending' || post._state === 'minimal';

	// Sets the height of embedded posts.
	useEffect(
		() => ( contentRef.current ? WPiFrameResize( contentRef.current ) : undefined ),
		[ post.use_excerpt ]
	);

	return (
		<>
			<ReaderFullPostFeaturedImage post={ post } maxWidth={ readerContentWidth() } />
			{ isLoading && <ReaderFullPostContentPlaceholder /> }
			{ post.use_excerpt ? (
				<>
					<PostExcerpt content={ post.better_excerpt ? post.better_excerpt : post.excerpt } />
					<PostExcerptLink siteName={ siteName } postUrl={ post.URL } />
				</>
			) : (
				<EmbedContainer>
					<AutoDirection>
						<div ref={ contentRef } className="reader-full-post__story-content-container">
							<ContentProcessor content={ post.content } />
						</div>
					</AutoDirection>
				</EmbedContainer>
			) }
		</>
	);
}

ReaderFullPostContent.propTypes = {
	post: PropTypes.object.isRequired,
	siteName: PropTypes.string,
};
