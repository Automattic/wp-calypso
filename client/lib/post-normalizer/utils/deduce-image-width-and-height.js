import { getUrlParts } from '@automattic/calypso-url';
import { PHOTON_HOSTNAME_PATTERN } from './max-width-photonish-url';

const POSITIVE_INT = /^[1-9]\d*$/;

function parsePositiveInt( value ) {
	if ( typeof value !== 'string' ) {
		return null;
	}
	const trimmed = value.trim();
	if ( ! POSITIVE_INT.test( trimmed ) ) {
		return null;
	}
	return Number( trimmed );
}

function parsePositiveDimensions( width, height ) {
	const numericWidth = Number( width );
	const numericHeight = Number( height );
	if (
		Number.isFinite( numericWidth ) &&
		Number.isFinite( numericHeight ) &&
		numericWidth > 0 &&
		numericHeight > 0
	) {
		return {
			width: numericWidth,
			height: numericHeight,
		};
	}
	return null;
}

// Extracts declared dimensions from Photon/WP.com URL query params before maxWidthPhotonishURL strips them.
function deduceFromUrl( url ) {
	if ( typeof url !== 'string' || ! url ) {
		return null;
	}

	const { hostname, searchParams } = getUrlParts( url );
	if ( ! hostname || ! PHOTON_HOSTNAME_PATTERN.test( hostname ) ) {
		return null;
	}

	const resize = searchParams.get( 'resize' );
	if ( resize ) {
		const parts = resize.split( ',' );
		if ( parts.length === 2 ) {
			const width = parsePositiveInt( parts[ 0 ] );
			const height = parsePositiveInt( parts[ 1 ] );
			if ( width && height ) {
				return { width, height };
			}
		}
	}

	const width = parsePositiveInt( searchParams.get( 'w' ) );
	const height = parsePositiveInt( searchParams.get( 'h' ) );
	if ( width && height ) {
		return { width, height };
	}

	return null;
}

export function deduceImageWidthAndHeight( image ) {
	if ( ! image ) {
		return null;
	}

	const direct = parsePositiveDimensions( image.width, image.height );
	if ( direct ) {
		return direct;
	}

	const natural = parsePositiveDimensions( image.naturalWidth, image.naturalHeight );
	if ( natural ) {
		return natural;
	}

	if ( image.dataset && image.dataset.origSize ) {
		const parts = image.dataset.origSize.split( ',' );
		if ( parts.length === 2 ) {
			const orig = parsePositiveDimensions( parts[ 0 ], parts[ 1 ] );
			if ( orig ) {
				return orig;
			}
		}
	}

	const url =
		( typeof image.getAttribute === 'function' ? image.getAttribute( 'src' ) : null ) ||
		image.src ||
		image.URL;

	return deduceFromUrl( url );
}
