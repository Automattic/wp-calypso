import { render, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useOdieAssistantContext } from '../../../context';
import { MessageContent } from '../message-content';
import type { Message } from '../../../types';

vi.mock( '../../../context', () => ( { useOdieAssistantContext: vi.fn() } ) );
vi.mock( '../forum-draft', () => ( { ForumDraft: () => <div>Forum draft</div> } ) );
vi.mock( '../user-message', () => ( { UserMessage: () => <div>Reply</div> } ) );

const message: Message = {
	content: 'Ask in the forums.',
	role: 'bot',
	type: 'message',
	context: {
		site_id: null,
		flags: { show_forum_topic_form: true },
		forum_topic_form: { show_form: true, title: 'Homepage', content: 'How do I get it back?' },
	},
};

describe( 'MessageContent forum draft', () => {
	it.each( [
		[ 'shows it to a logged-in user', { ID: 1, display_name: 'Jane' }, 1 ],
		[ 'hides it when nobody is logged in', undefined, 0 ],
	] )( '%s', ( _, currentUser, count ) => {
		( useOdieAssistantContext as Mock ).mockReturnValue( { chat: { messages: [] }, currentUser } );
		render( <MessageContent message={ message } /> );

		expect( screen.getByText( 'Reply' ) ).toBeVisible();
		expect( screen.queryAllByText( 'Forum draft' ) ).toHaveLength( count );
	} );
} );
