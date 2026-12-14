import { wpcom } from '../wpcom-fetcher';
import type { AnonymousPreviewSite } from './types';

/**
 * Makes a blank preview site, titled from the prompt, for someone who needn't be signed in.
 * WordPress.com rate-limits it by IP address.
 * @param prompt What the site should be.
 */
export async function createAnonymousPreviewSite(
	prompt: string
): Promise< AnonymousPreviewSite > {
	return wpcom.req.post(
		{
			path: '/wow-funnel/preview-sites/anonymous',
			apiNamespace: 'wpcom/v2',
		},
		{ prompt }
	);
}
