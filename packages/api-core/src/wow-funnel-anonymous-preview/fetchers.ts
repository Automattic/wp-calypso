import { wpcom } from '../wpcom-fetcher';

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
