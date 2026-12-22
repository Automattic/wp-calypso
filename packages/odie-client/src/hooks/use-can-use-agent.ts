import { useOdieAssistantContext } from '../context';
import { canUseAgent } from '../data/odie-agent';
import { useCurrentSupportInteraction } from '../data/use-current-support-interaction';
import { getOdieIdFromInteraction } from '../utils';
import { getBotSlug } from '../utils/get-bot-slug';
import { useLoggedOutSession } from './use-logged-out-session';

/**
 * Whether the next message to the bot can go through the agent endpoint. Other messages
 * go to `/odie/chat`.
 */
export const useCanUseAgent = () => {
	const {
		chat,
		isAgentEnabled = false,
		newInteractionsBotSlug,
		newLoggedOutInteractionsBotSlug,
		externalChatProvider,
		externalChatId,
	} = useOdieAssistantContext();
	const { data: interaction } = useCurrentSupportInteraction();
	const { isLoggedOutSession, loggedOutOdieChatId, botSlug } = useLoggedOutSession();

	return canUseAgent( {
		isEnabled: isAgentEnabled,
		isLoggedOutSession,
		botSlug: getBotSlug(
			interaction,
			newInteractionsBotSlug,
			botSlug ?? newLoggedOutInteractionsBotSlug,
			isLoggedOutSession
		),
		odieId: loggedOutOdieChatId || getOdieIdFromInteraction( interaction ),
		chat,
		hasExternalChat: !! ( externalChatProvider || externalChatId ),
	} );
};
