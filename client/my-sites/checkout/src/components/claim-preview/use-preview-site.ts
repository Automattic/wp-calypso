import { claimablePreviewSiteQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';

/**
 * Where previews live. The site's ID comes from checkout's address, which anyone can
 * write, so without this a link to our payment page could show a site elsewhere, and
 * Back would go to it.
 */
const isPreviewAddress = ( { protocol, hostname }: URL ) =>
	protocol === 'https:' && /\.(wpcomstaging|wordpress)\.com$/.test( hostname );

export interface PreviewSite {
	blogId: number;
	title: string;
	address: string;
	/**
	 * Where leaving checkout goes back to. Opening the preview from its link let this
	 * browser past Coming Soon, so its plain address is enough.
	 */
	url: string;
}

/**
 * The preview site checkout is claiming. None when the flag is off, or when this browser
 * can't claim it, it can't be read, it has already launched or it isn't at an address of
 * ours: checkout then goes on without showing it, and the claim, which comes before the
 * charge, has the last word.
 */
export function usePreviewSite( blogId: number | undefined ): {
	previewSite: PreviewSite | undefined;
	isLoading: boolean;
} {
	const { data, isLoading } = useQuery( {
		...claimablePreviewSiteQuery( blogId ?? 0 ),
		enabled: !! blogId && config.isEnabled( 'checkout/claim-preview' ),
	} );
	const url = data?.launch_status === 'unlaunched' ? new URL( data.URL ) : undefined;
	if ( ! data || ! url || ! isPreviewAddress( url ) ) {
		return { previewSite: undefined, isLoading };
	}
	const address = url.host;
	return {
		previewSite: { blogId: data.ID, title: data.name || address, address, url: data.URL },
		isLoading,
	};
}
