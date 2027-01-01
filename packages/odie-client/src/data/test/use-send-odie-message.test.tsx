import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { type Mock, vi } from 'vitest';
import wpcomRequest from 'wpcom-proxy-request';
import { useOdieAssistantContext } from '../../context';
import { useOdieChat } from '../use-odie-chat';
import { useSendOdieMessage } from '../use-send-odie-message';
import type { Chat, HumanSupportRequest, Message, SupportInteraction } from '../../types';
import type { ReactNode } from 'react';

vi.mock( '@automattic/data-stores', () => ( {
	HelpCenter: { register: () => 'automattic/help-center' },
} ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	isTestModeEnvironment: () => false,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useSelect: ( selector: ( select: unknown ) => unknown ) =>
		selector( () => ( { getCurrentUser: () => ( { ID: 1 } ) } ) ),
	useDispatch: () => ( { setLoggedOutOdieChat: vi.fn() } ),
} ) );

let mockLocationKey = 'chat';

vi.mock( 'react-router-dom', () => ( {
	useLocation: () => ( { search: '', pathname: '/odie', key: mockLocationKey } ),
	useNavigate: () => vi.fn(),
} ) );

vi.mock( 'wpcom-proxy-request', () => ( {
	default: vi.fn(),
	canAccessWpcomApis: () => true,
} ) );

vi.mock( '../../context', () => ( {
	useOdieAssistantContext: vi.fn(),
} ) );

const mockRequestHumanSupport = vi.fn();

vi.mock( '../../hooks', () => ( {
	useCreateZendeskConversation: () => vi.fn(),
	useRequestHumanSupport: () => {
		const { chat } = useOdieAssistantContext();
		return ( request: HumanSupportRequest ) => mockRequestHumanSupport( request, chat );
	},
} ) );

vi.mock( '../../hooks/use-logged-out-session', () => ( {
	useLoggedOutSession: () => ( { isLoggedOutSession: false } ),
} ) );

vi.mock( '../../hooks/use-open-interaction-status-map', () => ( {
	useOpenInteractionStatusMap: () => ( {} ),
} ) );

const mockGetOpenLiveInteractions = vi.fn( () => ( {
	mostRecentSupportInteractionId: null as string | null,
	hasReachedLimit: false,
} ) );

vi.mock( '../../utils/get-open-live-interactions', () => ( {
	getOpenLiveInteractions: () => mockGetOpenLiveInteractions(),
} ) );

vi.mock( '../../utils/is-agents-manager-available', () => ( {
	getIsAgentsManagerAvailable: () => false,
} ) );

let mockCurrentSupportInteraction: SupportInteraction | undefined;

vi.mock( '../use-current-support-interaction', () => ( {
	useCurrentSupportInteraction: () => ( { data: mockCurrentSupportInteraction } ),
} ) );

vi.mock( '../request-logged-out-wpcom-odie', () => ( {
	requestLoggedOutWpcomOdie: vi.fn(),
} ) );

// The hook imports useManageSupportInteraction from the data barrel.
vi.mock( '../index', () => ( {
	useManageSupportInteraction: () => ( {
		addEventToInteraction: vi.fn(),
		startNewInteraction: vi.fn().mockResolvedValue( { uuid: 'interaction-1' } ),
	} ),
} ) );

const userMessage: Message = {
	content: 'Can I pay for the plan with PayPal?',
	role: 'user',
	type: 'message',
};

const mockContext = ( overrides: Record< string, unknown > = {} ) =>
	( useOdieAssistantContext as Mock ).mockReturnValue( {
		selectedSiteId: 1,
		version: null,
		setChat: vi.fn(),
		setChatStatus: vi.fn(),
		setExperimentVariationName: vi.fn(),
		chat: { odieId: null, conversationId: null, messages: [], provider: 'odie', status: 'loaded' },
		isUserEligibleForPaidSupport: false,
		canConnectToZendesk: false,
		forceEmailSupport: false,
		trackEvent: vi.fn(),
		newInteractionsBotSlug: 'wpcom-workflow-support_chat',
		newLoggedOutInteractionsBotSlug: 'wpcom-workflow-chat_loggedout',
		externalChatProvider: null,
		externalChatId: null,
		...overrides,
	} );

const renderSendMessage = () => {
	const queryClient = new QueryClient( { defaultOptions: { mutations: { retry: false } } } );
	const wrapper = ( { children }: { children: ReactNode } ) => (
		<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
	);
	const context = ( useOdieAssistantContext as Mock )();
	return renderHook(
		() => {
			const [ chat, setChat ] = useState< Chat >( context.chat );
			( useOdieAssistantContext as Mock ).mockReturnValue( { ...context, chat, setChat } );
			return useSendOdieMessage( new AbortController().signal );
		},
		{ wrapper }
	);
};

const sendMessage = async ( expectedError?: unknown ) => {
	const { result } = renderSendMessage();
	await act( async () => {
		const sent = result.current.mutateAsync( userMessage );
		if ( expectedError ) {
			await expect( sent ).rejects.toBe( expectedError );
		} else {
			await sent;
		}
	} );

	return ( wpcomRequest as Mock ).mock.calls[ 0 ][ 0 ].body;
};

describe( 'useSendOdieMessage – checkout support variation', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( wpcomRequest as Mock ).mockResolvedValue( {
			chat_id: 5,
			messages: [ { message_id: 1, content: 'Yes, PayPal works.', role: 'bot', type: 'message' } ],
		} );
	} );

	afterEach( () => {
		mockCurrentSupportInteraction = undefined;
	} );

	it( 'sends the variation in the request context', async () => {
		mockContext( { checkoutSupportVariation: 'hybrid' } );

		const body = await sendMessage();

		expect( body.context ).toMatchObject( {
			selectedSiteId: 1,
			pathname: window.location.pathname,
			checkoutSupportVariation: 'hybrid',
		} );
	} );

	it( 'leaves the variation out when support was not opened from checkout', async () => {
		mockContext();

		const body = await sendMessage();

		expect( body.context ).not.toHaveProperty( 'checkoutSupportVariation' );
	} );

	// Without the version, Odie ran hybrid chats on the default bot, the one control gets. Asking
	// another bot for it, or switching a chat that started on another version, would break the chat.
	it.each( [
		{ chat: "hybrid's new chat", variation: 'hybrid', expected: '7.2.5' },
		{ chat: "control's new chat", variation: 'control', expected: undefined },
		{
			chat: "hybrid's new chat with another bot",
			variation: 'hybrid',
			botSlug: 'wpcom-plan-support',
			expected: undefined,
		},
		{ chat: "hybrid's ongoing chat", variation: 'hybrid', odieId: '123', expected: undefined },
	] )(
		'asks for bot version $expected in $chat',
		async ( { variation, botSlug, odieId, expected } ) => {
			mockContext( {
				checkoutSupportVariation: variation,
				...( botSlug && { newInteractionsBotSlug: botSlug } ),
			} );
			if ( odieId ) {
				mockCurrentSupportInteraction = {
					uuid: 'interaction-1',
					bot_slug: 'wpcom-workflow-support_chat',
					events: [ { event_source: 'odie', event_external_id: odieId } ],
				} as SupportInteraction;
			}

			const body = await sendMessage();

			expect( body.version ).toBe( expected );
		}
	);
} );

describe( 'useSendOdieMessage – the reply event', () => {
	const replyWithFlags = ( flags: Record< string, unknown > | null ) =>
		( wpcomRequest as Mock ).mockResolvedValue( {
			chat_id: 5,
			messages: [
				{
					message_id: 1,
					content: 'Yes, PayPal works.',
					role: 'bot',
					type: 'message',
					context: { site_id: null, flags },
				},
			],
		} );

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'records that the bot handed the chat to a human', async () => {
		const trackEvent = vi.fn();
		replyWithFlags( { forward_to_human_support: true } );
		mockContext( { trackEvent } );

		await sendMessage();

		expect( trackEvent ).toHaveBeenCalledWith( 'bot_reply_received', {
			forward_to_human_support: true,
		} );
	} );

	// Most replies come back with `flags: null`.
	it( 'records a reply without flags as not handing off', async () => {
		const trackEvent = vi.fn();
		replyWithFlags( null );
		mockContext( { trackEvent } );

		await sendMessage();

		expect( trackEvent ).toHaveBeenCalledWith( 'bot_reply_received', {
			forward_to_human_support: false,
		} );
	} );

	it( "doesn't record an empty reply", async () => {
		const trackEvent = vi.fn();
		( wpcomRequest as Mock ).mockResolvedValue( { chat_id: 5, messages: [] } );
		mockContext( { trackEvent } );

		await sendMessage();

		expect( trackEvent ).not.toHaveBeenCalledWith( 'bot_reply_received', expect.anything() );
	} );
} );

describe( 'useSendOdieMessage – asking for a human', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( wpcomRequest as Mock ).mockResolvedValue( {
			chat_id: 5,
			messages: [
				{
					message_id: 1,
					content: 'Let me connect you with a Happiness Engineer.',
					role: 'bot',
					type: 'message',
					context: {
						site_id: null,
						flags: {
							forward_to_human_support: true,
							is_emergency: true,
							emergency_type: 'checkout_broken',
							route_to_email: false,
						},
					},
				},
			],
		} );
	} );

	it( "passes the bot's flags with the request", async () => {
		mockContext( { isUserEligibleForPaidSupport: true, canConnectToZendesk: true } );

		await sendMessage();

		expect( mockRequestHumanSupport ).toHaveBeenCalledWith(
			expect.objectContaining( {
				createdFrom: 'automatic_escalation',
				flags: {
					isEmergency: true,
					emergencyType: 'checkout_broken',
					routeToEmail: false,
					isUnknownCharge: false,
				},
			} ),
			expect.objectContaining( { odieId: 5 } )
		);
	} );

	it( 'lets a routing step decide for a user without paid support', async () => {
		mockContext( { canConnectToZendesk: true, humanSupportRouting: { Step: () => null } } );

		await sendMessage();

		expect( mockRequestHumanSupport ).toHaveBeenCalledWith(
			expect.objectContaining( { createdFrom: 'automatic_escalation' } ),
			expect.objectContaining( { odieId: 5 } )
		);
	} );

	it( "keeps the bot's flags on the existing-conversation prompt", async () => {
		mockGetOpenLiveInteractions.mockReturnValueOnce( {
			mostRecentSupportInteractionId: 'interaction-9',
			hasReachedLimit: false,
		} );
		mockContext( { isUserEligibleForPaidSupport: true, canConnectToZendesk: true } );

		await sendMessage();

		// The prompt is shown instead of starting a chat; its button needs the bot's flags.
		expect( mockRequestHumanSupport ).not.toHaveBeenCalled();
		const { chat } = ( useOdieAssistantContext as Mock )();
		expect( chat.messages.at( -1 ) ).toMatchObject( {
			internal_message_id: 'existing-conversation-message',
			context: {
				flags: {
					forward_to_human_support: true,
					is_emergency: true,
					emergency_type: 'checkout_broken',
				},
			},
		} );
	} );

	it( "doesn't ask for a human for a user without paid support or a routing step", async () => {
		mockContext( { canConnectToZendesk: true } );

		await sendMessage();

		expect( mockRequestHumanSupport ).not.toHaveBeenCalled();
	} );
} );

describe( 'useSendOdieMessage – a saved chat without a reply', () => {
	const error = {
		code: 'process_user_message_error',
		message: '',
		data: { chat_id: 12 },
	};

	beforeEach( () => {
		vi.clearAllMocks();
		mockLocationKey = 'chat';
		mockContext( { isUserEligibleForPaidSupport: true, canConnectToZendesk: true } );
	} );

	it.each( [
		{ response: error, id: 12 },
		{ response: { chat_id: 15, messages: [] }, id: 15 },
		{ response: { code: 'chat_creation_failed' }, id: undefined },
	] )( 'hands off with chat ID $id when the request resolves', async ( { response, id } ) => {
		( wpcomRequest as Mock ).mockResolvedValue( response );

		await sendMessage();

		expect( mockRequestHumanSupport ).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining( { createdFrom: 'empty_response_error', isFromError: true } ),
			expect.objectContaining( {
				odieId: null,
				handoffChat: id ? { odieId: id, locationKey: 'chat' } : undefined,
			} )
		);
	} );

	it( 'keeps the chat for the support button when the request rejects', async () => {
		( wpcomRequest as Mock ).mockRejectedValue( error );

		await sendMessage( error );

		const { chat } = ( useOdieAssistantContext as Mock )();
		expect( chat ).toMatchObject( {
			odieId: null,
			handoffChat: { odieId: 12, locationKey: 'chat' },
		} );
		expect( chat.messages.at( -1 ).context.flags.is_error_message ).toBe( true );
		expect( mockRequestHumanSupport ).not.toHaveBeenCalled();
	} );

	it( 'ignores a late failure after the user starts a new chat', async () => {
		const pending = Promise.withResolvers< typeof error >();
		( wpcomRequest as Mock ).mockReturnValue( pending.promise );
		const { result, rerender } = renderSendMessage();

		act( () => result.current.mutate( userMessage ) );
		await waitFor( () => expect( wpcomRequest ).toHaveBeenCalled() );
		mockLocationKey = 'next-chat';
		rerender();
		pending.resolve( error );
		await waitFor( () => expect( result.current.isSuccess ).toBe( true ) );

		expect( mockRequestHumanSupport ).not.toHaveBeenCalled();
		expect( ( useOdieAssistantContext as Mock )().chat.handoffChat ).toBeUndefined();
	} );

	it( 'forgets the failed attempt when the user retries', async () => {
		const { chat } = ( useOdieAssistantContext as Mock )();
		mockContext( { chat: { ...chat, handoffChat: { odieId: 12, locationKey: 'chat' } } } );
		( wpcomRequest as Mock ).mockResolvedValue( {
			chat_id: 18,
			messages: [ { content: 'Yes, PayPal works.' } ],
		} );

		await sendMessage();

		const retriedChat = ( useOdieAssistantContext as Mock )().chat;
		expect( retriedChat.odieId ).toBe( 18 );
		expect( retriedChat.handoffChat ).toBeUndefined();
	} );
} );

describe( 'useSendOdieMessage – the cached chat', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockContext();
		( wpcomRequest as Mock ).mockResolvedValue( {
			chat_id: 123,
			messages: [ { message_id: 1, content: 'Yes, PayPal works.', role: 'bot', type: 'message' } ],
		} );
	} );

	afterEach( () => {
		mockCurrentSupportInteraction = undefined;
	} );

	it.each( [
		{ chat: 'a chat', botSlug: 'wpcom-workflow-support_chat' },
		{ chat: 'a legacy chat without a bot slug', botSlug: '' },
	] )( 'refetches $chat after a message is sent', async ( { botSlug } ) => {
		mockCurrentSupportInteraction = {
			uuid: 'interaction-1',
			bot_slug: botSlug,
			events: [ { event_source: 'odie', event_external_id: '123' } ],
		} as SupportInteraction;

		const queryClient = new QueryClient( {
			defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
		} );
		const wrapper = ( { children }: { children: ReactNode } ) => (
			<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
		);
		const { result } = renderHook(
			() => ( {
				// The chat id is a number, as `useGetCombinedChat` passes it.
				chat: useOdieChat( 123 ),
				sendOdieMessage: useSendOdieMessage( new AbortController().signal ),
			} ),
			{ wrapper }
		);
		const getChatRequests = () =>
			( wpcomRequest as Mock ).mock.calls.filter( ( [ request ] ) => request.method === 'GET' );

		await waitFor( () => expect( result.current.chat.isSuccess ).toBe( true ) );
		expect( getChatRequests() ).toHaveLength( 1 );

		await act( async () => {
			await result.current.sendOdieMessage.mutateAsync( userMessage );
		} );

		await waitFor( () => expect( getChatRequests() ).toHaveLength( 2 ) );
	} );
} );
