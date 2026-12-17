import { claimablePreviewSiteQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';

export interface PreviewSite {
	title: string;
	address: string;
	/**
	 * Where the visitor sees the preview, and where leaving checkout goes back to.
	 * Undefined while it's being set up.
	 */
	previewUrl?: string;
	/** A picture to show in place of the site itself. */
	screenshotUrl?: string;
}

/**
 * The preview site checkout is claiming. None when WordPress.com doesn't know it
 * or this browser can't claim it: checkout then goes on without showing it, and
 * the claim, which comes before the charge, has the last word.
 */
export function usePreviewSite(
	blogId: number | undefined,
	sample: PreviewSite | undefined
): { previewSite: PreviewSite | undefined; isLoading: boolean } {
	const { data, isLoading } = useQuery( {
		...claimablePreviewSiteQuery( blogId ?? 0 ),
		enabled: !! blogId && ! sample,
	} );
	if ( sample || ! data ) {
		return { previewSite: sample, isLoading };
	}
	const address = new URL( data.site_url ).host;
	return {
		previewSite: {
			title: data.title || address,
			address,
			previewUrl: data.preview_url ?? undefined,
		},
		isLoading,
	};
}
