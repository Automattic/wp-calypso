import { BigSkyIcon } from '@automattic/agenttic-ui';

import './chat-type-icon.scss';

const PersonIcon = () => (
	<svg width="22" height="22" viewBox="0 0 22 22" fill="none" xmlns="http://www.w3.org/2000/svg">
		<circle cx="11" cy="6.75" r="3.5" stroke="currentColor" strokeWidth="2" />
		<path
			d="M4 19v-1.5a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4V19"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
		/>
	</svg>
);

/** Decorative: the row's text already names the kind of chat. */
export const ChatTypeIcon = ( { type }: { type: 'ai' | 'happiness' } ) => (
	<span className="help-center-chat-type-icon" aria-hidden="true">
		{ type === 'ai' ? <BigSkyIcon size={ 22 } fullBleed /> : <PersonIcon /> }
	</span>
);
