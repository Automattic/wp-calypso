import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { OdieAssistant } from '..';
import { useOdieAssistantContext } from '../context';
import { useCurrentSupportInteraction } from '../data/use-current-support-interaction';
import type { Chat, SupportInteraction } from '../types';

const mockSendMessageButtonProps = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/zendesk-client', () => ( { zendeskMessageConverter: vi.fn() } ) );
vi.mock( 'smooch', () => ( { default: {} } ) );
vi.mock( '../context', () => ( {
	useOdieAssistantContext: vi.fn(),
	OdieAssistantProvider: () => null,
} ) );
vi.mock( '../data/use-current-support-interaction', () => ( {
	useCurrentSupportInteraction: vi.fn(),
} ) );
vi.mock( '../hooks/use-is-pending-direct-chat', () => ( {
	useIsPendingDirectChat: () => false,
} ) );
vi.mock( '../hooks/use-open-interaction-status-map', () => ( {
	useOpenLiveInteractions: () => ( { mostRecentSupportInteractionId: null, openCount: 0 } ),
} ) );
vi.mock( '../hooks/use-refresh-chat-on-focus', () => ( { useRefreshChatOnFocus: vi.fn() } ) );
vi.mock( '../hooks/use-track-chat-panel-closed', () => ( { useTrackChatPanelClosed: vi.fn() } ) );
vi.mock( '../components/message/messages-container', () => ( {
	MessagesContainer: () => <div>Messages</div>,
} ) );
vi.mock( '../components/closed-conversation-footer', () => ( {
	ClosedConversationFooter: () => null,
} ) );
vi.mock( '../components/send-message-input', () => ( {
	OdieSendMessageButton: ( props: { aiDisclosureId?: string } ) => {
		mockSendMessageButtonProps( props );
		return null;
	},
} ) );

function setUp( {
	provider = 'odie',
	sources = [ 'odie' ],
	isLoading = false,
	status = 'open',
	chatStatus = 'loaded',
}: {
	provider?: Chat[ 'provider' ];
	sources?: string[];
	isLoading?: boolean;
	status?: string;
	chatStatus?: Chat[ 'status' ];
} = {} ) {
	vi.mocked( useOdieAssistantContext ).mockReturnValue( {
		trackEvent: vi.fn(),
		currentUser: { display_name: 'Me' },
		chat: { messages: [], conversationId: null, provider, status: chatStatus } as Chat,
		aiDisclosureLine: 'You’re chatting with AI from WordPress.com Support.',
	} as unknown as ReturnType< typeof useOdieAssistantContext > );
	vi.mocked( useCurrentSupportInteraction ).mockReturnValue( {
		data: {
			uuid: 'interaction-1',
			status,
			events: sources.map( ( event_source ) => ( { event_external_id: '1', event_source } ) ),
		} as SupportInteraction,
		isLoading,
	} as unknown as ReturnType< typeof useCurrentSupportInteraction > );
}

const LINE = 'You’re chatting with AI from WordPress.com Support.';

describe( 'OdieAssistant AI disclosure line', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'shows the line with the product above the messages', () => {
		setUp();
		render( <OdieAssistant /> );

		const line = screen.getByText( LINE );
		expect( line.compareDocumentPosition( screen.getByText( 'Messages' ) ) ).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING
		);
	} );

	it( 'describes the input with the line', () => {
		setUp();
		render( <OdieAssistant /> );

		expect( mockSendMessageButtonProps ).toHaveBeenLastCalledWith( {
			aiDisclosureId: screen.getByText( LINE ).id,
			inputHint: null,
		} );
	} );

	it( 'hides the line while the interaction loads', () => {
		setUp( { isLoading: true } );
		render( <OdieAssistant /> );

		expect( screen.queryByText( LINE ) ).not.toBeInTheDocument();
	} );

	it( 'hides the line once the transfer to a person is recorded', () => {
		setUp( { sources: [ 'odie', 'zendesk' ], chatStatus: 'transfer' } );
		render( <OdieAssistant /> );

		expect( screen.queryByText( LINE ) ).not.toBeInTheDocument();
	} );

	it( 'shows the line again after a failed handoff', () => {
		setUp( { sources: [ 'odie', 'zendesk' ] } );
		render( <OdieAssistant /> );

		expect( screen.getByText( LINE ) ).toBeInTheDocument();
		expect( mockSendMessageButtonProps ).toHaveBeenLastCalledWith( {
			aiDisclosureId: screen.getByText( LINE ).id,
			inputHint: null,
		} );
	} );

	it( 'keeps the line on a past AI chat whose interaction has ended', () => {
		setUp( { status: 'closed' } );
		render( <OdieAssistant /> );

		expect( screen.getByText( LINE ) ).toBeInTheDocument();
		expect( mockSendMessageButtonProps ).not.toHaveBeenCalled();
	} );

	it( 'hides the line once the chat is with a person', () => {
		setUp( { provider: 'zendesk' } );
		render( <OdieAssistant /> );

		expect( screen.queryByText( LINE ) ).not.toBeInTheDocument();
	} );

	it( 'hides the line while the chat loads its first messages', () => {
		setUp( { chatStatus: 'loading' } );
		render( <OdieAssistant /> );

		expect( screen.queryByText( LINE ) ).not.toBeInTheDocument();
	} );
} );
