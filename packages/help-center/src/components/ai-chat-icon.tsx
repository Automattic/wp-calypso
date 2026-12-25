import { BigSkyIcon } from '@automattic/agenttic-ui';
import clsx from 'clsx';

import './ai-chat-icon.scss';

const COLORS = [ 'purple', 'pink', 'blue', 'yellow', 'green' ];

/**
 * Decorative: the row's text already names the kind of chat, and the colors are only for variety.
 * The color comes from the chat's ID, not its position, so a chat keeps it when the list changes.
 */
export const AiChatIcon = ( { chatId }: { chatId: string } ) => {
	const color = COLORS[ Number( chatId ) % COLORS.length ] ?? COLORS[ 0 ];

	return (
		<span className={ clsx( 'help-center-ai-chat-icon', `is-${ color }` ) } aria-hidden="true">
			<BigSkyIcon size={ 22 } fullBleed />
		</span>
	);
};
