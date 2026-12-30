import { previewSiteGuestLinkQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { SitePicture } from './site-picture';

/** The only page a preview lets frame it: production's, and staging's. */
const FRAME_ORIGIN = 'https://wordpress.com';

/** An unlaunched preview, live, for the browser that can claim it. A plain picture elsewhere. */
export function PreviewPicture( { blogId, title }: { blogId: number; title: string } ) {
	const { data } = useQuery( {
		...previewSiteGuestLinkQuery( blogId ),
		enabled: window.location.origin === FRAME_ORIGIN,
	} );
	return <SitePicture url={ data?.guest_url } title={ title } />;
}
