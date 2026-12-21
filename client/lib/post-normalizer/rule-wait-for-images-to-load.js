import debugFactory from 'debug';
import {
	NUMBER_OF_IMAGES_TO_CHECK,
	applyKnownImages,
	applyLoadedImages,
	resolveKnownImageDimensions,
} from './utils';

const debug = debugFactory( 'calypso:post-normalizer:wait-for-images-to-load' );

function imageForURL( imageUrl ) {
	const img = new Image();
	img.src = imageUrl;
	return img;
}

function promiseForImage( image ) {
	if ( image.complete && image.naturalWidth > 0 ) {
		return Promise.resolve( image );
	}
	return new Promise( ( resolve, reject ) => {
		image.onload = () => resolve( image );
		image.onerror = () => reject( image );
	} );
}

export default function waitForImagesToLoad( post ) {
	const resolution = resolveKnownImageDimensions( post );
	const { imagesToCheck, knownImages, hasUnknownImages } = resolution;

	if ( imagesToCheck.length === 0 ) {
		return Promise.resolve( post );
	}

	if ( ! hasUnknownImages ) {
		return Promise.resolve( applyKnownImages( post, resolution ) );
	}

	const uniqueUrlsToCheck = [ ...new Set( imagesToCheck.slice( 0, NUMBER_OF_IMAGES_TO_CHECK ) ) ];

	return new Promise( ( resolve ) => {
		const imagesLoaded = {};

		let promises = uniqueUrlsToCheck.map( ( imageUrl ) => {
			if ( imageUrl in knownImages ) {
				return Promise.resolve( knownImages[ imageUrl ] );
			}
			return promiseForImage( imageForURL( imageUrl ) );
		} );

		promises.forEach( ( promise ) => {
			promise
				.then( ( image ) => {
					// keep track of what loaded successfully. Note these will be out of order.
					imagesLoaded[ image.src ] = image;
				} )
				.catch( ( err ) => {
					// ignore what did not, but return the promise chain to success
					debug( 'failed to load image', err, post );
					return null;
				} )
				.then( () => {
					// check to see if all of the promises have settled
					// if so, accept what loaded and resolve the main promise
					promises = promises.filter( ( p ) => p !== promise );
					if ( promises.length === 0 ) {
						const imagesInOrder = imagesToCheck
							.map( ( src ) => imagesLoaded[ src ] )
							.filter( Boolean );
						resolve( applyLoadedImages( post, imagesInOrder ) );
					}
				} )
				.catch( ( err ) => {
					debug( 'Fulfilling promise failed', err );
				} );
		} );
	} );
}
