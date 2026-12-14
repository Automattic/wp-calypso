import { safeImageUrl } from '@automattic/calypso-url';

/**
 * Returns the image URL resized to `width` pixels wide. WordPress.com attachment URLs resize
 * themselves through the `w` parameter; other hosts go through Photon, which takes the same one.
 * Unlike `resizeImageUrl`, it doesn't depend on the device pixel ratio, so the server and the
 * client render the same URL.
 */
export function getResizedImageUrl( url: string, width: number ): string | null {
	const safeUrl = safeImageUrl( url );

	if ( ! safeUrl || ! /^https?:\/\//.test( safeUrl ) ) {
		return null;
	}

	const resizedUrl = new URL( safeUrl );
	[ 'w', 'h', 'resize', 'fit' ].forEach( ( param ) => resizedUrl.searchParams.delete( param ) );
	resizedUrl.searchParams.set( 'w', String( width ) );

	return resizedUrl.href;
}

export function getResizedImageSrcSet( url: string, widths: number[] ): string | undefined {
	const candidates = widths.flatMap( ( width ) => {
		const resizedUrl = getResizedImageUrl( url, width );
		return resizedUrl ? [ `${ resizedUrl } ${ width }w` ] : [];
	} );

	return candidates.length ? candidates.join( ', ' ) : undefined;
}
