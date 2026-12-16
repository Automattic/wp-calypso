import { wpcom } from '../wpcom-fetcher';
import type { AnonymousPreviewGuestLink } from './types';

/**
 * The prompt a person pastes into their own AI assistant to make a preview there, through the
 * anonymous MCP endpoint it names. Answers 404 while there is none to offer.
 */
export async function fetchAnonymousPreviewAgentPrompt(): Promise< { prompt: string } > {
	return wpcom.req.get( {
		path: '/wow-funnel/preview-sites/anonymous/agent-prompt',
		apiNamespace: 'wpcom/v2',
	} );
}

/**
 * A single-use link that shows an unlaunched preview to whoever opens it, without "Coming soon".
 * The claim cookie the create set authorizes it. Answers 409 while the preview is setting up.
 * @param blogId The preview's site ID.
 */
export async function fetchAnonymousPreviewGuestLink(
	blogId: number
): Promise< AnonymousPreviewGuestLink > {
	return wpcom.req.post( {
		path: `/wow-funnel/preview-sites/anonymous/${ blogId }/guest-link`,
		apiNamespace: 'wpcom/v2',
	} );
}
