import { BigSkyIcon } from '@automattic/agenttic-ui';

import './ai-chat-icon.scss';

/** Decorative: the row's text already names the kind of chat. */
export const AiChatIcon = () => (
	<span className="help-center-ai-chat-icon" aria-hidden="true">
		<BigSkyIcon size={ 18 } fullBleed />
	</span>
);
