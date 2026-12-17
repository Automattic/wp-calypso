import { previewSiteGuestLinkQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { SitePicture } from './site-picture';

/** The only origin a guest link can be framed on. */
const GUEST_FRAME_ORIGIN = 'https://wordpress.com';

/**
 * An unlaunched preview, live, for the browser that can claim it. Development
 * hosts show it through its share link.
 */
export function PreviewPicture( { blogId, title }: { blogId: number; title: string } ) {
	const { data } = useQuery( previewSiteGuestLinkQuery( blogId ) );
	const url = window.location.origin === GUEST_FRAME_ORIGIN ? data?.guest_url : data?.preview_url;
	return <SitePicture url={ url ?? undefined } title={ title } />;
}
