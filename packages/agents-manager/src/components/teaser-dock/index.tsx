import { MemoryRouter } from 'react-router-dom';
import { AgentsManagerContextProvider } from '../../contexts';
import { useAiChatEntryState } from '../../hooks/use-ai-chat-entry-state';
import { NO_SITE } from '../../utils/agent-session';
import { TeaserDock } from './teaser-dock';
import type { AgentTeaserData } from './types';

interface Props {
	/** The name of the current section, sent as `section` on the entry-button events. */
	sectionName: string;
	/** What the teaser shows and links to, from the host's inline data. */
	teaser: AgentTeaserData;
}

/**
 * The WordPress Agent teaser for sites that cannot use the agent yet. It shows
 * the agent's entry buttons and its panel, with an upgrade prompt where the chat
 * would be. It never renders the chat, so no agent config, provider or session
 * is loaded.
 */
export function AgentTeaser( { sectionName, teaser }: Props ) {
	// A teaser host loads no saved state, but waiting for the store, as the Agents Manager
	// does, renders the entry buttons after the editor applies its fullscreen preference.
	// Before that the admin bar reads as hidden, and `isAdminBarInEditor()` keeps its first
	// answer, so both the toolbar and the top-bar button would show. For `wp-e2e-tests`
	// user agents the store has no resolver, so they see no teaser, as they see no chat.
	const { hasLoaded } = useAiChatEntryState();

	if ( ! hasLoaded ) {
		return null;
	}

	return (
		// The context provider and the entry buttons navigate on click; the teaser
		// has one screen, so a router with no routes makes that a no-op.
		<MemoryRouter>
			<AgentsManagerContextProvider value={ { sectionName, siteKey: NO_SITE } }>
				<TeaserDock teaser={ teaser } />
			</AgentsManagerContextProvider>
		</MemoryRouter>
	);
}
