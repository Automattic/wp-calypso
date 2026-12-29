import { fetchMessagingAuth } from '@automattic/zendesk-client';
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { blinkTitleWhileAway } from '../../embed/title';
import HelpCenterSmooch from '../help-center-smooch';

const mockSmooch = vi.hoisted( () => ( {
	init: vi.fn(),
	destroy: vi.fn(),
	render: vi.fn(),
	on: vi.fn(),
	off: vi.fn(),
	getConversationById: vi.fn().mockResolvedValue( {} ),
} ) );

vi.mock( 'smooch', () => ( { default: mockSmooch } ) );

const mockRemoveUnreadReplies = vi.hoisted( () => vi.fn() );
const mockGetUnreadConversations = vi.hoisted( () => vi.fn() );

vi.mock( '@automattic/calypso-analytics', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/calypso-analytics' ) >(
		'@automattic/calypso-analytics'
	) ),
	recordTracksEvent: vi.fn(),
} ) );

vi.mock( '@automattic/odie-client/src/data', () => ( {
	useGetUnreadConversations: () => mockGetUnreadConversations,
} ) );

vi.mock( '../../embed/title', () => ( { blinkTitleWhileAway: vi.fn() } ) );

vi.mock( '@automattic/odie-client/src/utils/csat', () => ( {
	isZendeskIntroMessage: vi.fn().mockReturnValue( false ),
} ) );

vi.mock( '@automattic/zendesk-client', () => ( {
	// Like the real hook, only load the script when chat is allowed.
	useLoadZendeskMessaging: ( allowChat: boolean ) => ( { isMessagingScriptLoaded: allowChat } ),
	useAuthenticateZendeskMessaging: () => ( {
		data: { jwt: 'test-jwt', externalId: 'test-ext-id', isLoggedIn: true },
	} ),
	fetchMessagingAuth: vi.fn(),
	isTestModeEnvironment: vi.fn().mockReturnValue( false ),
	getSmoochIntegrationId: ( key?: string | null ) =>
		key ? `integration-id-${ key }` : 'integration-id',
	useCanConnectToZendeskMessaging: () => ( { data: true } ),
	addUnreadReplyToDocumentTitle: vi.fn(),
	removeUnreadRepliesFromDocumentTitle: mockRemoveUnreadReplies,
} ) );

vi.mock( '@automattic/data-stores', () => ( {
	HelpCenter: {
		register: vi.fn().mockReturnValue( 'help-center' ),
		store: { name: 'help-center' },
	},
} ) );

// Changed by the open human chat tests.
let mockIsEligibleForChat = true;
// Changed by the tests of a message coming in: the chat only listens once it has loaded.
let mockIsChatLoaded = false;
// Changed by the unread count tests.
let mockIsHelpCenterShown = false;
let mockIsMinimized = false;
// Changed by the integration tests.
let mockZendeskIntegrationKey: string | null = null;

// Mock the real on-disk modules that are transitively loaded via src/hooks.
// Without these, the entire dependency graph tries to load, pulling in
// @wordpress/components, @wordpress/rich-text, etc., which fail in jsdom.
vi.mock( '../../hooks', () => ( {
	useChatStatus: () => ( { isEligibleForChat: mockIsEligibleForChat } ),
} ) );

vi.mock( '../../stores', () => ( {
	HELP_CENTER_STORE: 'help-center',
} ) );

vi.mock( '../../contexts/HelpCenterContext', () => ( {
	useFeatureConfig: () => ( {
		chat: { hasPremiumSupport: false, zendeskIntegrationKey: mockZendeskIntegrationKey },
	} ),
	useHelpCenterContext: () => ( { currentUser: { ID: 1 } } ),
} ) );

vi.mock( '../../components/utils', () => ( {
	getClientId: vi.fn().mockReturnValue( 'client-id' ),
	getZendeskConversations: vi.fn().mockReturnValue( [] ),
} ) );

// eslint-disable-next-line no-var
var mockInvalidateQueries: Mock;
// eslint-disable-next-line no-var
var mockFetchQuery: Mock;
vi.mock( '@tanstack/react-query', () => {
	mockInvalidateQueries = vi.fn().mockResolvedValue( undefined );
	mockFetchQuery = vi.fn();
	return {
		useQueryClient: () => ( {
			invalidateQueries: mockInvalidateQueries,
			fetchQuery: mockFetchQuery,
		} ),
		QueryClient: vi.fn(),
	};
} );

const mockSetIsChatLoaded = vi.fn();
vi.mock( '@wordpress/data', () => ( {
	useSelect: vi.fn( ( selector: ( s: unknown ) => unknown ) =>
		selector( () => ( {
			isHelpCenterShown: () => mockIsHelpCenterShown,
			getIsMinimized: () => mockIsMinimized,
			getIsChatLoaded: () => mockIsChatLoaded,
			getAreSoundNotificationsEnabled: () => false,
			getHasPremiumSupport: () => false,
			getZendeskConnectionStatus: () => null,
		} ) )
	),
	useDispatch: () => ( {
		setIsChatLoaded: mockSetIsChatLoaded,
		setZendeskClientId: vi.fn(),
		setZendeskConnectionStatus: vi.fn(),
		setSupportTypingStatus: vi.fn(),
	} ),
} ) );

vi.mock( '@wordpress/element', async () => ( {
	...( await vi.importActual< typeof import( '@wordpress/element' ) >( '@wordpress/element' ) ),
} ) );

describe( 'HelpCenterSmooch – Smooch.destroy() error handling (regression)', () => {
	const destroyError = new Error( 'SDK not fully initialized' );

	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.render.mockImplementation( () => {} );
	} );

	it( 'still calls Smooch.init() after Smooch.destroy() throws', async () => {
		mockSmooch.destroy.mockRejectedValueOnce( destroyError );
		mockSmooch.init.mockResolvedValue( undefined );

		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'enters the catch/retry branch when Smooch.init() fails after destroy() throws', async () => {
		const initError = new Error( 'Smooch.init failed' );
		mockSmooch.destroy.mockRejectedValueOnce( destroyError );
		mockSmooch.init.mockRejectedValueOnce( initError );

		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		// The catch branch calls setIsChatLoaded(false) a second time.
		// Before the fix only one call happens (the one before destroy()),
		// so this assertion would fail.
		expect( mockSetIsChatLoaded ).toHaveBeenCalledTimes( 2 );
		expect( mockSetIsChatLoaded ).toHaveBeenNthCalledWith( 1, false ); // pre-destroy reset
		expect( mockSetIsChatLoaded ).toHaveBeenNthCalledWith( 2, false ); // catch branch
	} );

	it( 'does not produce an unhandled rejection when Smooch.destroy() throws on unmount', async () => {
		mockSmooch.destroy.mockResolvedValueOnce( undefined ); // init-time destroy: succeeds
		mockSmooch.init.mockResolvedValue( undefined );
		mockSmooch.destroy.mockRejectedValueOnce( destroyError ); // cleanup destroy: throws

		const unhandledErrors: unknown[] = [];
		const onUnhandled = ( event: PromiseRejectionEvent ) => {
			unhandledErrors.push( event.reason );
			event.preventDefault(); // prevent Jest from also catching it
		};
		window.addEventListener( 'unhandledrejection', onUnhandled );

		let unmount!: () => void;
		try {
			await act( async () => {
				( { unmount } = render( <HelpCenterSmooch enableAuth /> ) );
				await new Promise( ( r ) => setTimeout( r, 0 ) );
			} );

			await act( async () => {
				unmount();
				await new Promise( ( r ) => setTimeout( r, 0 ) );
			} );
		} finally {
			window.removeEventListener( 'unhandledrejection', onUnhandled );
		}

		expect( unhandledErrors ).toHaveLength( 0 );
	} );
} );

describe( 'HelpCenterSmooch – onInvalidAuth refreshes the messenger auth (regression)', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.render.mockImplementation( () => {} );
		mockSmooch.destroy.mockResolvedValue( undefined );
		mockSmooch.init.mockResolvedValue( undefined );
	} );

	it( 'refreshes the same messenger query the component subscribes to and returns the fresh JWT', async () => {
		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		// Grab the delegate Smooch was initialized with.
		const initOptions = mockSmooch.init.mock.calls[ 0 ][ 0 ];
		const { onInvalidAuth } = initOptions.delegate;

		mockFetchQuery.mockResolvedValueOnce( {
			jwt: 'fresh-jwt',
			externalId: 'test-ext-id',
			isLoggedIn: true,
		} );

		let returnedJwt: string | undefined;
		await act( async () => {
			returnedJwt = await onInvalidAuth();
		} );

		// Smooch receives the refreshed token.
		expect( returnedJwt ).toBe( 'fresh-jwt' );

		// It must refresh the exact key the component reads (type 'messenger',
		// initializeWidget true) — NOT the old orphan 'zendesk' key — so authJwtRef
		// picks up the new token. isTestModeEnvironment() is mocked to false.
		const expectedKey = [ 'getMessagingAuth', 'messenger', false, true ];
		expect( mockInvalidateQueries ).toHaveBeenCalledWith( { queryKey: expectedKey } );
		const fetchArgs = mockFetchQuery.mock.calls[ 0 ][ 0 ];
		expect( fetchArgs.queryKey ).toEqual( expectedKey );

		// The query function fetches the messenger auth with the widget login flow.
		fetchArgs.queryFn();
		expect( fetchMessagingAuth ).toHaveBeenCalledWith( 'messenger', true );
	} );
} );

describe( 'HelpCenterSmooch – open human chats', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.render.mockImplementation( () => {} );
		mockSmooch.init.mockResolvedValue( undefined );
		mockIsEligibleForChat = false;
	} );

	afterEach( () => {
		mockIsEligibleForChat = true;
	} );

	it( 'starts the chat for a user without paid support who has an open human chat', async () => {
		await act( async () => {
			render( <HelpCenterSmooch enableAuth hasOpenZendeskChat /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not start the chat for a user without paid support or an open human chat', async () => {
		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init ).not.toHaveBeenCalled();
	} );
} );

describe( 'HelpCenterSmooch – messaging integration', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.render.mockImplementation( () => {} );
		mockSmooch.init.mockResolvedValue( undefined );
	} );

	afterEach( () => {
		mockZendeskIntegrationKey = null;
	} );

	it( 'initializes Smooch on the default integration', async () => {
		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init ).toHaveBeenCalledWith(
			expect.objectContaining( { integrationId: 'integration-id' } )
		);
	} );

	it( "initializes Smooch on the product's integration", async () => {
		mockZendeskIntegrationKey = 'woo';

		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init ).toHaveBeenCalledWith(
			expect.objectContaining( { integrationId: 'integration-id-woo' } )
		);
	} );
} );

describe( 'HelpCenterSmooch – a message from support', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockIsChatLoaded = true;
	} );

	afterEach( () => {
		mockIsChatLoaded = false;
	} );

	it.each( [
		[ 'blinks the title of a page that is only the Help Center', true, 1 ],
		[ 'leaves alone the title of a page it is a panel on', false, 0 ],
	] )( '%s', ( _name, blinksTitle, times ) => {
		render( <HelpCenterSmooch enableAuth blinksTitle={ blinksTitle } /> );
		const [ , hear ] =
			mockSmooch.on.mock.calls.find( ( [ event ] ) => event === 'message:received' ) ?? [];

		hear( { role: 'business' }, { conversation: { id: 'conversation' } } );

		expect( blinkTitleWhileAway ).toHaveBeenCalledTimes( times );
	} );
} );

describe( 'HelpCenterSmooch – unread replies in the tab title', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.render.mockImplementation( () => {} );
		mockSmooch.init.mockResolvedValue( undefined );
		mockIsChatLoaded = true;
	} );

	afterEach( () => {
		mockIsChatLoaded = false;
	} );

	/**
	 * Embedded, Smooch reports every reply as read the moment it arrives, so the tab title lost
	 * "(1) New message" a second later and agents saw replies as read that nobody had seen.
	 */
	it( 'starts Smooch without its embedded view, which marks every reply as read', async () => {
		await act( async () => {
			render( <HelpCenterSmooch enableAuth /> );
			await new Promise( ( r ) => setTimeout( r, 0 ) );
		} );

		expect( mockSmooch.init.mock.calls[ 0 ][ 0 ].embedded ).toBe( false );
	} );

	/**
	 * A chat read in another tab left "(1) New message" in this one, while an agent reading the chat
	 * must not clear it.
	 */
	it.each( [
		[ 'customer', 'user', [ [ 'conversation-1' ] ] ],
		[ 'agent', 'business', [] ],
	] )(
		'takes a chat out of the tab title only when the %s reads it',
		async ( _, role, expectedCalls ) => {
			await act( async () => {
				render( <HelpCenterSmooch enableAuth /> );
				await new Promise( ( r ) => setTimeout( r, 0 ) );
			} );
			const [ , onRead ] = mockSmooch.on.mock.calls.find(
				( [ event ] ) => event === 'conversation:read'
			);

			onRead( { role, userId: 'user-1', lastRead: 1 }, { conversation: { id: 'conversation-1' } } );

			expect( mockRemoveUnreadReplies.mock.calls ).toEqual( expectedCalls );
		}
	);
} );

describe( 'HelpCenterSmooch – unread count for a reply', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockSmooch.init.mockResolvedValue( undefined );
		mockSmooch.getConversationById.mockResolvedValue( {} );
		mockIsChatLoaded = true;
		mockIsHelpCenterShown = true;
	} );

	afterEach( () => {
		mockIsChatLoaded = false;
		mockIsHelpCenterShown = false;
		mockIsMinimized = false;
	} );

	/**
	 * A reply that came in while the Help Center was minimized stayed unread but didn't count on
	 * the minimized Help Center, while an open Help Center leaves the count to the chat it shows.
	 */
	it.each( [
		[ 'counts a reply while the Help Center is minimized', true, 1 ],
		[ 'leaves the count to the chat while the Help Center is open', false, 0 ],
	] )( '%s', async ( _name, isMinimized, times ) => {
		mockIsMinimized = isMinimized;
		render( <HelpCenterSmooch enableAuth /> );
		const [ , hear ] =
			mockSmooch.on.mock.calls.find( ( [ event ] ) => event === 'message:received' ) ?? [];
		// The count is also read once when the chat loads.
		mockGetUnreadConversations.mockClear();

		await act( async () => {
			hear( { role: 'business' }, { conversation: { id: 'conversation' } } );
		} );

		expect( mockGetUnreadConversations ).toHaveBeenCalledTimes( times );
	} );
} );
