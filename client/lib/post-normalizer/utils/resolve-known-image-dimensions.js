import { deduceImageWidthAndHeight } from './deduce-image-width-and-height';
import { thumbIsLikelyImage } from './thumb-is-likely-image';

export const NUMBER_OF_IMAGES_TO_CHECK = 10;

export function convertImageToObject( image ) {
	const returnObj = {
		src: image.src,
		// use natural height and width
		width: image.naturalWidth,
		height: image.naturalHeight,
	};

	if ( typeof Image !== 'undefined' && image instanceof Image && image.complete ) {
		returnObj.fetched = true;
	}

	return returnObj;
}

export function applyLoadedImages( post, images ) {
	if ( post.featured_image ) {
		if ( ! images.some( ( img ) => img.src === post.featured_image ) ) {
			// featured image didn't load, nix it
			post.featured_image = null;
		}
	}

	post.images = images.map( convertImageToObject );

	post.content_images = ( post.content_images ?? [] )
		.map( ( image ) => post.images.find( ( img ) => img.src === image.src ) )
		.filter( Boolean );

	// this adds height/width to images
	post.content_media = ( post.content_media ?? [] ).map( ( media ) => {
		if ( media.mediaType === 'image' ) {
			const img = post.images.find( ( image ) => image.src === media.src );
			return { ...media, ...img };
		}
		return media;
	} );

	return post;
}

export function resolveKnownImageDimensions( post ) {
	const knownImages = {};
	const imagesToCheck = [];
	const attachments = post?.attachments ? Object.values( post.attachments ) : null;
	const featuredMedia =
		post?.featured_media?.type === 'image' && post.featured_media.uri ? post.featured_media : null;

	function checkAndRememberDimensions( image, url ) {
		if ( ! url ) {
			return;
		}

		let knownDimensions = image && deduceImageWidthAndHeight( image );

		if ( ! knownDimensions && attachments ) {
			for ( const attachment of attachments ) {
				if ( attachment?.URL === url ) {
					knownDimensions = deduceImageWidthAndHeight( attachment );
					if ( knownDimensions ) {
						break;
					}
				}
			}
		}

		if ( ! knownDimensions && featuredMedia && featuredMedia.uri === url ) {
			knownDimensions = deduceImageWidthAndHeight( featuredMedia );
		}

		if ( knownDimensions ) {
			knownImages[ url ] = {
				src: url,
				naturalWidth: knownDimensions.width,
				naturalHeight: knownDimensions.height,
			};
		}
		imagesToCheck.push( url );
	}

	if ( thumbIsLikelyImage( post?.post_thumbnail ) ) {
		checkAndRememberDimensions( post.post_thumbnail, post.post_thumbnail.URL );
	} else if ( post?.featured_image ) {
		checkAndRememberDimensions( null, post.featured_image );
	}

	( post?.content_images ?? [] ).forEach( ( image ) =>
		checkAndRememberDimensions( image, image?.src )
	);

	const imagesWithinLimit = imagesToCheck.slice( 0, NUMBER_OF_IMAGES_TO_CHECK );
	const hasUnknownImages = imagesWithinLimit.some( ( url ) => ! ( url in knownImages ) );

	return {
		imagesToCheck,
		knownImages,
		hasUnknownImages,
	};
}

export function applyKnownImages( post, resolution = resolveKnownImageDimensions( post ) ) {
	const { imagesToCheck, knownImages, hasUnknownImages } = resolution;
	if ( hasUnknownImages || imagesToCheck.length === 0 ) {
		return post;
	}

	const checkedUrls = new Set( imagesToCheck.slice( 0, NUMBER_OF_IMAGES_TO_CHECK ) );
	const imagesInOrder = imagesToCheck
		.filter( ( src ) => checkedUrls.has( src ) )
		.map( ( src ) => knownImages[ src ] );

	return applyLoadedImages( post, imagesInOrder );
}
