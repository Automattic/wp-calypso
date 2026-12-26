import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { useOdieAssistantContext } from '../../../context';
import { CHAT_CLIENT_TIMEOUT_MS, MessagesContainer } from '../messages-container';
import type {
	HumanSupportRequest,
	HumanSupportRouting,
	HumanSupportRoutingStepProps,
	Message,
} from '../../../types';

const mockCreateZendeskConversation = vi.fn();
const mockNavigate = vi.fn();
const mockSetSearchParams = vi.fn();
const mockGetOpenLiveInteractions = vi.fn();
const mockAddMessage = vi.fn();
const mockTrackEvent = vi.fn();

// Changed by each test.
let mockSearchParams = new URLSearchParams();
let mockIsTestMode = false;

vi.mock( '@automattic/i18n-utils', () => ( {
	useHasEnTranslation: () => () => true,
	localizeUrl: ( url: string ) => url,
} ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	isTestModeEnvironment: () => mockIsTestMode,
} ) );

vi.mock( '@wordpress/components', () => ( {
	Spinner: () => null,
} ) );

vi.mock( 'react-router-dom', () => ( {
	useNavigate: () => mockNavigate,
	useNavigationType: () => 'PUSH',
	useSearchParams: () => [ mockSearchParams, mockSetSearchParams ],
} ) );

vi.mock( '../../../constants', () => ( {
	getConversationLimitReachedMessage: () => ( { internal_message_id: 'limit' } ),
	getDirectChatWaitingMessage: () => ( {
		content: 'What happens next',
		role: 'bot',
		type: 'message',
	} ),
	getOdieEmailFallbackMessage: () => ( { internal_message_id: 'email-fallback' } ),
	getOdieInitialMessage: () => ( { content: 'Hi', role: 'bot', type: 'message' } ),
	getOdieZendeskConnectionErrorMessage: () => ( { internal_message_id: 'connection-error' } ),
	ODIE_DEFAULT_BOT_SLUG_LEGACY: 'wpcom-support-chat',
} ) );

vi.mock( '../../../context', () => ( {
	useOdieAssistantContext: vi.fn(),
} ) );

vi.mock( '../../../data/use-current-support-interaction', () => ( {
	useCurrentSupportInteraction: () => ( { data: undefined } ),
} ) );

vi.mock( '../../../hooks', () => ( {
	useAutoScroll: () => false,
	useCreateZendeskConversation: () => mockCreateZendeskConversation,
	// Without a routing step, asking for a human starts the chat.
	useRequestHumanSupport:
		() =>
		( { flags, ...request }: { flags: unknown; createdFrom: string } ) =>
			mockCreateZendeskConversation( request ),
	useZendeskMessageListener: () => {},
	useUpdateDocumentTitle: () => {},
} ) );

vi.mock( '../../../hooks/use-help-center-chat-scroll', () => ( {
	useHelpCenterChatScroll: () => {},
} ) );

vi.mock( '../../../hooks/use-logged-out-session', () => ( {
	useLoggedOutSession: () => ( { isLoggedOutSession: false } ),
} ) );

vi.mock( '../../../hooks/use-open-interaction-status-map', () => ( {
	useOpenInteractionStatusMap: () => ( {} ),
} ) );

vi.mock( '../../../utils/get-open-live-interactions', () => ( {
	getOpenLiveInteractions: () => mockGetOpenLiveInteractions(),
} ) );

vi.mock( '..', () => ( {
	default: ( { message }: { message: { content?: string } } ) => <p>{ message.content }</p>,
} ) );
vi.mock( '../jump-to-recent', () => ( { JumpToRecent: () => null } ) );
vi.mock( '../messages-cluster/messages-cluster', () => ( { MessagesClusterizer: () => null } ) );
vi.mock( '../thinking-placeholder', () => ( {
	ThinkingPlaceholder: ( { content }: { content?: string } ) => <p>{ content }</p>,
} ) );
vi.mock( '../zendesk-typing-indicator', () => ( { ZendeskTypingIndicator: () => null } ) );

const mockSetPendingHumanSupportRequest = vi.fn();

const RoutingStep = ( { request, startChat, dismiss }: HumanSupportRoutingStepProps ) => (
	<div>
		<p>Routing { request.createdFrom }</p>
		<button onClick={ () => startChat() }>Start chat</button>
		<button onClick={ dismiss }>Dismiss</button>
	</div>
);

const mockContext = ( {
	isUserEligibleForPaidSupport = true,
	isChatLoaded = true,
	forceEmailSupport = false,
	chatStatus = 'loaded',
	// The route has no interaction, so it leads to a new chat, without an odieId.
	odieId = null as number | null,
	humanSupportRouting = null as HumanSupportRouting | null,
	pendingHumanSupportRequest = null as HumanSupportRequest | null,
	messages = [] as Message[],
} = {} ) => {
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		chat: {
			provider: 'odie',
			conversationId: null,
			odieId,
			messages,
			status: chatStatus,
		},
		addMessage: mockAddMessage,
		trackEvent: mockTrackEvent,
		isChatLoaded,
		isUserEligibleForPaidSupport,
		forceEmailSupport,
		isLoadingZendeskHistory: false,
		humanSupportRouting,
		pendingHumanSupportRequest,
		setPendingHumanSupportRequest: mockSetPendingHumanSupportRequest,
	} );
};

// A new element each time, so a rerender renders again with the current context.
const container = () => (
	<MessagesContainer
		currentUser={ { ID: 1, display_name: 'Test' } as never }
		setInputHint={ vi.fn() }
	/>
);

const renderDirectLink = ( context: Parameters< typeof mockContext >[ 0 ] = {} ) => {
	mockSearchParams = new URLSearchParams( 'provider=zendesk' );
	mockContext( context );
	return render( container() );
};

beforeEach( () => {
	vi.clearAllMocks();
	// No open live chat to go back to, and below the limit.
	mockGetOpenLiveInteractions.mockReturnValue( {
		mostRecentSupportInteractionId: null,
		hasReachedLimit: false,
	} );
} );

describe( 'MessagesContainer greeting', () => {
	// The greeting introduces the AI, so someone who went straight to a person shouldn't get it.
	it.each( [
		[
			'skips it while waiting to start the chat with a person',
			'provider=zendesk',
			'loaded',
			false,
		],
		[
			'skips it while waiting for the first message to a person',
			'direct-zd-chat=1&start-on-message=1',
			'loaded',
			false,
		],
		[ 'skips it while the chat with a person is created', 'direct-zd-chat=1', 'transfer', false ],
		[ 'greets when that chat fails and the AI is back', 'direct-zd-chat=1', 'loaded', true ],
	] )( '%s', ( _name, params, chatStatus, isGreeted ) => {
		mockSearchParams = new URLSearchParams( params );
		mockContext( { isChatLoaded: false, chatStatus } );

		render( container() );

		expect( screen.queryByText( 'Hi' ) !== null ).toBe( isGreeted );
	} );
} );

describe( 'MessagesContainer waiting for the first message', () => {
	// Says what happens next only in the empty chat that waits for the user to write, not while a
	// chat with a person is requested, while an open one loads or once there's a message to show.
	it.each( [
		[ 'says what happens next in the empty chat', 'direct-zd-chat=1&start-on-message=1', [], true ],
		[
			'drops it once the first message is sent',
			'direct-zd-chat=1&start-on-message=1',
			[ { content: 'My card was declined', role: 'user', type: 'message' } ],
			false,
		],
		[
			"doesn't show it while the chat client loads",
			'provider=zendesk&start-on-message=1',
			[],
			false,
		],
		[
			"doesn't show it while the open chat the link leads to loads",
			'direct-zd-chat=1&start-on-message=1&id=open-chat',
			[],
			false,
		],
	] )( '%s', ( _name, params, messages, isShown ) => {
		mockSearchParams = new URLSearchParams( params );
		mockContext( { isChatLoaded: false, messages: messages as Message[] } );

		render( container() );

		expect( screen.queryByText( 'What happens next' ) !== null ).toBe( isShown );
	} );
} );

describe( 'MessagesContainer direct link to a human', () => {
	it( 'opens a new human chat with paid support', () => {
		// The chat client is loaded.
		renderDirectLink();

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( { createdFrom: 'direct_url' } );
		expect( mockAddMessage ).not.toHaveBeenCalled();
	} );

	it( 'waits for the first message when the link asks the chat to start on one', () => {
		// Opening it would otherwise make a ticket for someone who never asks anything.
		mockSearchParams = new URLSearchParams( 'provider=zendesk&start-on-message=1' );
		mockContext();

		render( container() );

		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		expect( mockSearchParams.toString() ).toBe( 'start-on-message=1&direct-zd-chat=1' );
	} );

	it( 'opens it from the chat on show when the link is followed from another chat', () => {
		// The provider swaps in the new chat afterwards; the human chat replaces both.
		renderDirectLink( { odieId: 5 } );

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( { createdFrom: 'direct_url' } );
	} );

	it( "doesn't open a new human chat without paid support, even with the chat client loaded", () => {
		// For example, to reopen an open human chat.
		renderDirectLink( { isUserEligibleForPaidSupport: false } );

		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		expect( mockSearchParams.get( 'provider' ) ).toBeNull();
	} );

	it( 'offers email instead when support is email-only', () => {
		renderDirectLink( { forceEmailSupport: true } );

		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		expect( mockAddMessage ).toHaveBeenCalledWith( { internal_message_id: 'email-fallback' } );
		expect( mockTrackEvent ).toHaveBeenCalledWith( 'direct_chat_unavailable', {
			reason: 'email_only',
		} );
		expect( mockSearchParams.get( 'provider' ) ).toBeNull();
	} );

	it( 'waits for the chat to load before saying why', () => {
		const { rerender } = renderDirectLink( { forceEmailSupport: true, chatStatus: 'loading' } );

		expect( mockAddMessage ).not.toHaveBeenCalled();
		expect( mockSearchParams.get( 'provider' ) ).toBe( 'zendesk' );

		mockContext( { forceEmailSupport: true } );
		rerender( container() );

		expect( mockAddMessage ).toHaveBeenCalledWith( { internal_message_id: 'email-fallback' } );
	} );

	it( 'offers the open chats when the user has reached the limit', () => {
		mockGetOpenLiveInteractions.mockReturnValue( {
			mostRecentSupportInteractionId: null,
			hasReachedLimit: true,
		} );

		renderDirectLink();

		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		expect( mockAddMessage ).toHaveBeenCalledWith( { internal_message_id: 'limit' } );
		expect( mockAddMessage ).toHaveBeenCalledTimes( 1 );
	} );

	describe( 'while the chat client loads', () => {
		beforeEach( () => {
			vi.useFakeTimers();
		} );

		afterEach( () => {
			vi.useRealTimers();
		} );

		it( 'shows that a human is being requested', () => {
			renderDirectLink( { isChatLoaded: false } );

			expect( screen.getByText( 'Requesting human support…' ) ).toBeInTheDocument();
			expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
			expect( mockAddMessage ).not.toHaveBeenCalled();
		} );

		it( 'says it could not connect when the chat client takes too long', () => {
			renderDirectLink( { isChatLoaded: false } );

			act( () => {
				vi.advanceTimersByTime( CHAT_CLIENT_TIMEOUT_MS );
			} );

			expect( mockAddMessage ).toHaveBeenCalledWith( { internal_message_id: 'connection-error' } );
			expect( mockAddMessage ).toHaveBeenCalledTimes( 1 );
			expect( mockTrackEvent ).toHaveBeenCalledWith( 'direct_chat_unavailable', {
				reason: 'chat_client_timeout',
			} );
			expect( mockSearchParams.get( 'provider' ) ).toBeNull();
			expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		} );

		it( 'opens the chat when the chat client loads in time', () => {
			const { rerender } = renderDirectLink( { isChatLoaded: false } );

			act( () => {
				vi.advanceTimersByTime( CHAT_CLIENT_TIMEOUT_MS - 1 );
			} );
			mockContext( { isChatLoaded: true } );
			rerender( container() );
			act( () => {
				vi.advanceTimersByTime( CHAT_CLIENT_TIMEOUT_MS );
			} );

			expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( { createdFrom: 'direct_url' } );
			expect( mockAddMessage ).not.toHaveBeenCalled();
		} );
	} );
} );

describe( 'MessagesContainer routing step', () => {
	const request: HumanSupportRequest = {
		createdFrom: 'automatic_escalation',
		isFromError: false,
		escalationOnSecondAttempt: true,
		flags: {
			isEmergency: true,
			emergencyType: 'site_down',
			routeToEmail: false,
			isUnknownCharge: false,
		},
	};

	it( 'shows the routing step for a pending request', () => {
		mockContext( {
			humanSupportRouting: { Step: RoutingStep },
			pendingHumanSupportRequest: request,
		} );
		render( container() );

		expect( screen.getByText( 'Routing automatic_escalation' ) ).toBeInTheDocument();
		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
	} );

	it( "doesn't show it without a pending request", () => {
		mockContext( { humanSupportRouting: { Step: RoutingStep } } );
		render( container() );

		expect( screen.queryByText( /Routing/ ) ).not.toBeInTheDocument();
	} );

	it( 'starts the chat for the request when the step chooses chat', async () => {
		mockContext( {
			humanSupportRouting: { Step: RoutingStep },
			pendingHumanSupportRequest: request,
		} );
		render( container() );

		await userEvent.click( screen.getByText( 'Start chat' ) );

		expect( mockSetPendingHumanSupportRequest ).toHaveBeenCalledWith( null );
		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( {
			createdFrom: 'automatic_escalation',
			isFromError: false,
			escalationOnSecondAttempt: true,
		} );
	} );

	it( 'passes what the step learned to the chat', async () => {
		const StepWithValues = ( { startChat }: HumanSupportRoutingStepProps ) => (
			<button
				onClick={ () =>
					startChat( {
						siteUrl: 'https://store.example',
						ticketFields: { 25254766: 'woocommerce_subscriptions' },
					} )
				}
			>
				Start chat
			</button>
		);
		mockContext( {
			humanSupportRouting: { Step: StepWithValues },
			pendingHumanSupportRequest: request,
		} );
		render( container() );

		await userEvent.click( screen.getByText( 'Start chat' ) );

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith(
			expect.objectContaining( {
				createdFrom: 'automatic_escalation',
				siteUrl: 'https://store.example',
				ticketFields: { 25254766: 'woocommerce_subscriptions' },
			} )
		);
	} );

	const offer: Message = {
		content: '',
		role: 'bot',
		type: 'message',
		context: {
			site_id: null,
			question_tags: { inquiry_type: 'request-for-human-support' },
			flags: {
				forward_to_human_support: true,
				is_emergency: true,
				emergency_type: 'site_down',
				route_to_email: false,
				is_unknown_charge: false,
			},
		},
	};
	const userMessage: Message = {
		content: 'Can I talk to a person?',
		role: 'user',
		type: 'message',
	};

	/**
	 * The step shows in place of the bot's request for a human, and the bot doesn't ask twice, so
	 * after Cancel the user had no way to a person until they reloaded. A request that is still the
	 * chat's last message, after a reload or an earlier Cancel, already offers one.
	 */
	it.each( [
		[ 'offers a person again', [ userMessage ], [ [ offer ] ] ],
		[ "doesn't offer a person twice in a row", [ userMessage, offer ], [] ],
	] )(
		'drops the request and %s when the step dismisses it',
		async ( _name, messages, addedMessages ) => {
			mockContext( {
				humanSupportRouting: { Step: RoutingStep },
				pendingHumanSupportRequest: request,
				messages,
			} );
			render( container() );

			await userEvent.click( screen.getByText( 'Dismiss' ) );

			expect( mockSetPendingHumanSupportRequest ).toHaveBeenCalledWith( null );
			expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
			expect( mockAddMessage.mock.calls ).toEqual( addedMessages );
		}
	);

	it( 'requests a human from a direct link without paid support', () => {
		// The routing step decides who gets a human.
		renderDirectLink( {
			isUserEligibleForPaidSupport: false,
			humanSupportRouting: { Step: RoutingStep },
		} );

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( { createdFrom: 'direct_url' } );
	} );

	it( 'waits for the chat the link leads to before asking for a human', () => {
		// Following the link from another chat: the provider swaps the new chat in after this renders.
		const { rerender } = renderDirectLink( {
			humanSupportRouting: { Step: RoutingStep },
			odieId: 5,
		} );

		expect( mockCreateZendeskConversation ).not.toHaveBeenCalled();
		expect( mockSearchParams.get( 'provider' ) ).toBe( 'zendesk' );

		mockContext( { humanSupportRouting: { Step: RoutingStep } } );
		rerender( container() );

		expect( mockCreateZendeskConversation ).toHaveBeenCalledWith( { createdFrom: 'direct_url' } );
	} );
} );

describe( 'MessagesContainer forum draft mock', () => {
	const mockedReply = () => screen.queryByText( /I drafted a question/ );
	const firstMessage = [ { content: 'Hello', role: 'user', type: 'message' } ] as Message[];

	beforeEach( () => {
		window.history.replaceState( {}, '', '/?help-center=forum-draft' );
		mockSearchParams = new URLSearchParams();
		mockIsTestMode = true;
	} );

	afterEach( () => {
		window.history.replaceState( {}, '', '/' );
		mockIsTestMode = false;
	} );

	it( 'stays off outside test environments', () => {
		mockIsTestMode = false;
		mockContext();
		render( container() );

		expect( mockedReply() ).toBeNull();
	} );

	it( 'stays when the first message gives the chat an ID, and goes in another chat', () => {
		mockContext();
		const { rerender } = render( container() );
		expect( mockedReply() ).not.toBeNull();

		mockContext( { messages: firstMessage } );
		mockSearchParams = new URLSearchParams( 'id=new-chat' );
		rerender( container() );
		expect( mockedReply() ).not.toBeNull();

		mockSearchParams = new URLSearchParams( 'id=other-chat' );
		rerender( container() );
		expect( mockedReply() ).toBeNull();
	} );

	it( 'goes when an existing chat is opened before the first message', () => {
		mockContext();
		const { rerender } = render( container() );
		mockSearchParams = new URLSearchParams( 'id=other-chat' );
		rerender( container() );

		expect( mockedReply() ).toBeNull();
	} );
} );
