import { getAgentsManagerInlineData } from './get-agents-manager-inline-data';

/**
 * True where the host loads the agent teaser instead of the chat: a site that
 * cannot use the agent yet. The host says so by setting `agentsManagerData.teaser`.
 */
export function isAgentTeaserHost(): boolean {
	return !! getAgentsManagerInlineData()?.teaser;
}
