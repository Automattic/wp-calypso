import { fireEvent, render, screen } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useOdieAssistantContext } from '../../../context';
import { SuggestedReplies } from '../suggested-replies';

const mockSendMessage = vi.fn().mockResolvedValue( undefined );

vi.mock( '@automattic/agenttic-ui', () => ( {
	Suggestions: ( {
		suggestions,
		onSubmit,
	}: {
		suggestions: Array< { id: string; label: string } >;
		onSubmit: ( suggestion: { id: string; label: string } ) => void;
	} ) =>
		suggestions.map( ( suggestion ) => (
			<button key={ suggestion.id } onClick={ () => onSubmit( suggestion ) }>
				{ suggestion.label }
			</button>
		) ),
} ) );

vi.mock( '../../../constants', () => ( { PLANS_PRESALES_LAUNCHER_CONTEXT: 'plans-presales' } ) );
vi.mock( '../../../context', () => ( { useOdieAssistantContext: vi.fn() } ) );
vi.mock( '../../../hooks', () => ( {
	useSendChatMessage: () => ( { sendMessage: mockSendMessage } ),
} ) );

const trackEvent = vi.fn();

const mockContext = ( overrides = {} ) =>
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		trackEvent,
		chat: {
			provider: 'odie',
			status: 'loaded',
			messages: [
				{
					role: 'bot',
					context: { suggestions: [ { label: 'Domains', prompt: 'How do I add a domain?' } ] },
				},
			],
		},
		...overrides,
	} );

beforeEach( () => {
	vi.clearAllMocks();
} );

describe( 'SuggestedReplies', () => {
	it( 'sends the prompt of the chosen reply, and records its ID but not its text', () => {
		mockContext();
		render( <SuggestedReplies /> );

		fireEvent.click( screen.getByRole( 'button', { name: 'Domains' } ) );

		expect( mockSendMessage ).toHaveBeenCalledWith( {
			content: 'How do I add a domain?',
			role: 'user',
			type: 'message',
		} );
		expect( trackEvent ).toHaveBeenCalledWith( 'chat_suggested_reply_click', {
			suggestion_id: 'suggested-reply-0',
		} );
	} );

	it( 'leaves room for the presales prompts', () => {
		mockContext( { launcherContext: 'plans-presales' } );
		render( <SuggestedReplies /> );

		expect( screen.queryByRole( 'button' ) ).toBeNull();
	} );
} );
