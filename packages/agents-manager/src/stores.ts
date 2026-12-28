/**
 * External Dependencies
 */
import * as AgentsManager from '@automattic/data-stores/src/agents-manager';
import { isAgentTeaserHost } from './utils/is-agent-teaser-host';
import { isReaderChatHost } from './utils/is-reader-chat-agent';

export const AGENTS_MANAGER_STORE = AgentsManager.register( {
	// The teaser must not read or save the chat state: it is one preference per user across their sites.
	shouldUsePersistedState: () => ! isReaderChatHost() && ! isAgentTeaserHost(),
} );
