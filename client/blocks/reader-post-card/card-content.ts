import { EXCERPT_OMITTED_SELECTOR } from 'calypso/lib/post-normalizer/rule-create-better-excerpt';
import { domForHtml, isSameImage } from 'calypso/lib/post-normalizer/utils';
import type { ImageSource } from 'calypso/lib/post-normalizer/utils/is-featured-image-in-content';
import type { Post } from 'calypso/reader/data/post';

type ContentImage = ImageSource & { mediaType?: string };

export type CardPost = Post & {
	content?: string;
	content_images?: ContentImage[];
	content_media?: ContentImage[];
	featured_image?: string | null;
};

const getCardImage = ( { canonical_media: media }: CardPost ) =>
	media?.mediaType === 'image' ? media.src : undefined;

// `content_media` keeps the original upload's URL, which `content_images` can lose.
const getContentImages = ( post: CardPost ) =>
	post.content_media?.filter( ( { mediaType } ) => mediaType === 'image' ) ??
	post.content_images ??
	[];

/** Whether the image the card shows is also in the post's content. */
export function isCardImageInContent( post: CardPost ): boolean {
	const cardImage = getCardImage( post );
	if ( ! cardImage ) {
		return false;
	}

	// An image other than the featured one was picked from the content.
	return (
		cardImage !== post.featured_image ||
		getContentImages( post ).some( ( image ) => isSameImage( cardImage, image ) )
	);
}

/**
 * Whether the content has anything the card leaves out: media, tables and quotes, text missing from
 * the excerpt such as captions, or an image that isn't the one the card shows.
 */
export function hasContentMissingFromCard( post: CardPost ): boolean {
	const cardImage = getCardImage( post );
	if (
		getContentImages( post ).some( ( image ) => ! cardImage || ! isSameImage( cardImage, image ) )
	) {
		return true;
	}
	if ( ! post.content ) {
		return false;
	}

	const content = domForHtml( post.content );
	const cardVideo =
		post.canonical_media?.mediaType === 'video' ? post.canonical_media.src : undefined;
	return (
		!! content.querySelector( 'audio, video, table, blockquote, object, embed' ) ||
		Array.from( content.querySelectorAll( 'iframe' ) ).some( ( { src } ) => src !== cardVideo ) ||
		Array.from( content.querySelectorAll( EXCERPT_OMITTED_SELECTOR ) ).some(
			( { textContent } ) => !! textContent?.trim()
		)
	);
}
