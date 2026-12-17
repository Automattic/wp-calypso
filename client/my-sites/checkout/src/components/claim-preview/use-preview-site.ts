import { claimablePreviewSiteQuery } from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';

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
 * can't claim it, it can't be read or it has already launched: checkout then goes on without
 * showing it, and the claim, which comes before the charge, has the last word.
 */
export function usePreviewSite( blogId: number | undefined ): {
	previewSite: PreviewSite | undefined;
	isLoading: boolean;
} {
	const { data, isLoading } = useQuery( {
		...claimablePreviewSiteQuery( blogId ?? 0 ),
		enabled: !! blogId && config.isEnabled( 'checkout/claim-preview' ),
	} );
	if ( data?.launch_status !== 'unlaunched' ) {
		return { previewSite: undefined, isLoading };
	}
	const address = new URL( data.URL ).host;
	return {
		previewSite: { blogId: data.ID, title: data.name || address, address, url: data.URL },
		isLoading,
	};
}
