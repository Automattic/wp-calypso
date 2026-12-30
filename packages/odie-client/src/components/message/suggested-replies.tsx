import { Suggestions } from '@automattic/agenttic-ui';
import { PLANS_PRESALES_LAUNCHER_CONTEXT } from '../../constants';
import { useOdieAssistantContext } from '../../context';
import { useSendChatMessage } from '../../hooks';
import { getSuggestedReplies } from '../../utils/get-suggested-replies';
import { trackConversationStart } from '../../utils/track-conversation-start';
import './intro-suggestions.scss';

export const SuggestedReplies = () => {
	const { chat, launcherContext, trackEvent } = useOdieAssistantContext();
	const { sendMessage } = useSendChatMessage();
	const suggestions = getSuggestedReplies( chat );

	// The presales assistant shows its own prompts in the same place.
	if ( ! suggestions.length || launcherContext === PLANS_PRESALES_LAUNCHER_CONTEXT ) {
		return null;
	}

	return (
		<Suggestions
			className="odie-intro-suggestions odie-intro-suggestions--followups"
			layout="horizontal"
			translateY={ 0 }
			suggestions={ suggestions }
			onSubmit={ ( { id, label, prompt } ) => {
				const content = prompt ?? label;
				trackEvent( 'chat_suggested_reply_click', { suggestion_id: id } );
				trackConversationStart( chat, content, trackEvent );
				sendMessage( { content, role: 'user', type: 'message' } ).catch( () => {} );
			} }
		/>
	);
};
