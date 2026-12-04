import { useEffect, useState } from 'react';
import resizeImageUrl from 'calypso/lib/resize-image-url';

// The width `SiteIcon` requests by default, before the retina multiplier.
const SITE_ICON_IMG_SIZE = 120;

/**
 * Returns the icon URL only when its image can fill a square of `size` CSS pixels.
 *
 * Photon never upscales, so a site whose only icon is a small favicon sends back that
 * favicon at its real size, and stretching it across the tile makes it blurry. Treat
 * such an icon, and one that fails to load, as missing so `SiteIcon` shows its no-icon
 * placeholder instead. The icon stays in place while it loads, so sites with a full-size
 * icon render as before.
 * @param iconUrl The site icon URL from the subscription.
 * @param size    The tile size in CSS pixels.
 * @returns The icon URL, or null when the icon is too small or broken.
 */
export default function useSharpSiteIcon(
	iconUrl: string | null | undefined,
	size: number
): string | null {
	const [ rejectedUrl, setRejectedUrl ] = useState< string | null >( null );

	useEffect( () => {
		if ( ! iconUrl ) {
			return;
		}

		// Request the same URL `SiteIcon` renders, so the browser fetches it once.
		const src = resizeImageUrl( iconUrl.replace( /\/$/, '' ), SITE_ICON_IMG_SIZE, null );
		if ( ! src ) {
			return;
		}

		let cancelled = false;
		const image = new window.Image();
		image.onload = () => {
			// An SVG without intrinsic dimensions reports 0 and scales cleanly, so keep it.
			const largest = Math.max( image.naturalWidth, image.naturalHeight );
			if ( ! cancelled && largest > 0 && largest < size ) {
				setRejectedUrl( iconUrl );
			}
		};
		image.onerror = () => {
			if ( ! cancelled ) {
				setRejectedUrl( iconUrl );
			}
		};
		image.src = src;

		return () => {
			cancelled = true;
		};
	}, [ iconUrl, size ] );

	return iconUrl && iconUrl !== rejectedUrl ? iconUrl : null;
}
