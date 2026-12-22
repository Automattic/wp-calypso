/**
 * Gutenberg teaser variant entry point.
 *
 * Loaded in the block editor on sites that cannot use the WordPress Agent yet.
 * It shows the agent's entry button and panel with an upgrade prompt, and holds
 * none of the Agents Manager's chat runtime: no agent config, provider, session
 * or agent request. The host picks this bundle by name, so such a site can never
 * load the chat by mistake.
 */

import './config';
import { AgentTeaser } from '@automattic/agents-manager/src/components/teaser-dock';
import { getAgentsManagerInlineData } from '@automattic/agents-manager/src/utils/get-agents-manager-inline-data';
import { registerPlugin } from '@wordpress/plugins';

const inlineData = getAgentsManagerInlineData();
const teaser = inlineData?.teaser;

// Without an upgrade link there is nothing to offer, so show nothing.
if ( teaser?.upgradeUrl ) {
	registerPlugin( 'jetpack-agents-manager-teaser', {
		render: () => (
			<AgentTeaser sectionName={ inlineData.sectionName || 'gutenberg-teaser' } teaser={ teaser } />
		),
	} );
}
