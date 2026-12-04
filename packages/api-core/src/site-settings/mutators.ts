import { wpcom } from '../wpcom-fetcher';
import type { SiteSettings } from './types';

export async function updateSiteSettings(
	siteId: number,
	data: Partial< SiteSettings >
): Promise< Partial< SiteSettings > > {
	const { updated } = await wpcom.req.post(
		{
			path: `/sites/${ siteId }/settings`,
			apiVersion: '1.4',
		},
		data
	);
	return updated;
}

interface UploadedMediaResponse {
	media?: { ID: number; URL: string }[];
}

/**
 * Uploads an image to the site's media library and sets it as the site icon.
 * Unlike the onboarding helper, this leaves `site_logo` untouched.
 */
export async function uploadAndSetSiteIcon( siteId: number, file: File ): Promise< number > {
	const upload: UploadedMediaResponse = await wpcom.req.post( {
		path: `/sites/${ siteId }/media/new`,
		apiVersion: '1.1',
		formData: [ [ 'media[]', file ] ],
	} );

	const mediaId = upload.media?.[ 0 ]?.ID;
	if ( ! mediaId ) {
		throw new Error( 'The upload did not return a media ID.' );
	}

	await wpcom.req.post(
		{
			path: `/sites/${ siteId }/settings`,
			apiNamespace: 'wp/v2',
		},
		{ site_icon: mediaId }
	);

	return mediaId;
}
