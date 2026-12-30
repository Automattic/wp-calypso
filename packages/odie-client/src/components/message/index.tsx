import { useOdieAssistantContext } from '../../context';
import { MessageContent } from './message-content';
import type { Message } from '../../types';
import './style.scss';

export type ChatMessageProps = {
	message: Message;
	header?: React.ReactNode;
};

const ChatMessage = ( { message, header }: ChatMessageProps ) => {
	const { botName } = useOdieAssistantContext();

	return botName ? <MessageContent message={ message } header={ header } /> : null;
};

export default ChatMessage;
