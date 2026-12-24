import { EXCERPT_OMITTED_SELECTOR } from 'calypso/lib/post-normalizer/rule-create-better-excerpt';
import { domForHtml, isSameImage } from 'calypso/lib/post-normalizer/utils';
import type { ImageSource } from 'calypso/lib/post-normalizer/utils/is-featured-image-in-content';
import type { Post } from 'calypso/reader/data/post';

type ContentImage = ImageSource & { mediaType?: string };

export type CardPost = Post & {
	content?: string;
	content_media?: ContentImage[];
};

// `content_media` keeps the original upload's URL, which `content_images` can lose.
const getContentImages = ( post: CardPost ) =>
	post.content_media?.filter( ( { mediaType } ) => mediaType === 'image' ) ?? [];

const isCardImage = ( { canonical_media: media }: CardPost, image: ContentImage ) =>
	media?.mediaType === 'image' && !! media.src && isSameImage( media.src, image );

/** Whether the image the card shows is also in the post's content. */
export function isCardImageInContent( post: CardPost ): boolean {
	return getContentImages( post ).some( ( image ) => isCardImage( post, image ) );
}

/**
 * Whether the content has anything the card leaves out: media, tables and quotes, text missing from
 * the excerpt such as captions, or an image that isn't the one the card shows.
 */
export function hasContentMissingFromCard( post: CardPost ): boolean {
	// The card shows one image. Count them too, since `isCardImage` ignores the host, so it can match
	// a different image with the same path.
	const images = getContentImages( post );
	if ( images.length > 1 || images.some( ( image ) => ! isCardImage( post, image ) ) ) {
		return true;
	}
	if ( ! post.content ) {
		return false;
	}

	const content = domForHtml( post.content );
	const cardVideo =
		post.canonical_media?.mediaType === 'video' ? post.canonical_media.src : undefined;
	return (
		!! content.querySelector( 'audio, video, table, blockquote' ) ||
		Array.from( content.querySelectorAll( 'iframe' ) ).some( ( { src } ) => src !== cardVideo ) ||
		Array.from( content.querySelectorAll( EXCERPT_OMITTED_SELECTOR ) ).some(
			( { textContent } ) => !! textContent?.trim()
		)
	);
}
