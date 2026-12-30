import { getUrlParts } from '@automattic/calypso-url';
import { isPhotonHost } from 'calypso/lib/post-normalizer/utils/is-photon-host';
import { isUrlLikelyAnImage } from 'calypso/lib/post-normalizer/utils/is-url-likely-an-image';

export interface ImageSource {
	src: string;
	originalSrc?: string;
}

interface PostWithImages {
	featured_image?: string | null;
	post_thumbnail?: { URL?: string } | null;
	content_media?: Array< ImageSource & { mediaType: string } >;
	images?: ImageSource[];
}

// Suffixes WordPress appends to generated copies of an upload, e.g. `photo-771x1024.jpg` or `photo-scaled.jpg`.
const WP_IMAGE_VARIANT_SUFFIX = /(?:-(?:\d+x\d+|scaled|rotated))+(?=\.[a-z0-9]+$)/i;

function getPathname( uri: string ): string {
	const { pathname, hostname } = getUrlParts( uri );
	const path = isPhotonHost( hostname )
		? pathname.substring( pathname.indexOf( '/', 1 ) )
		: pathname;

	return path.replace( WP_IMAGE_VARIANT_SUFFIX, '' );
}

/** Whether a content image is the image at the URL, or a copy of it in another size or on another host. */
export function isSameImage( uri: string, { src, originalSrc }: ImageSource ): boolean {
	if ( src === uri || originalSrc === uri ) {
		return true;
	}
	// Other image URLs may only differ in their query string.
	if ( ! isUrlLikelyAnImage( uri ) ) {
		return false;
	}

	const path = getPathname( uri );
	return getPathname( src ) === path || ( !! originalSrc && getPathname( originalSrc ) === path );
}

/** Returns the one-based position of the matching image in the content, or false. */
export function isFeaturedImageInContent( post: PostWithImages ): false | number {
	const featured = post.featured_image || post.post_thumbnail?.URL;
	if ( ! featured || ! isUrlLikelyAnImage( featured ) ) {
		return false;
	}

	// Only content_media retains the original upload URL. The images list starts with the thumbnail.
	const images =
		post.content_media?.filter( ( media ) => media.mediaType === 'image' ) ??
		post.images?.slice( 1 ) ??
		[];
	const index = images.findIndex( ( image ) => isSameImage( featured, image ) );
	return index === -1 ? false : index + 1;
}
