import { getResizedImageUrl } from './get-resized-image-url';
import type { SiteStarterGalleryImage } from '@automattic/api-core';

// Like the desktop shots, the library's phone mockups are 1440×900. The device occupies
// only the center quarter of the image, so keep the full resolution for the phone crop.
export function getPhoneScreenshotUrl( image: SiteStarterGalleryImage ) {
	return /[-_]phone[-_]home\b/i.test( image.url ) ? getResizedImageUrl( image.url, 1440 ) : null;
}
