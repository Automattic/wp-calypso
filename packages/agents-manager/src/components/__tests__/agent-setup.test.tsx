import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import {
	getSessionId,
	saveSessionId,
	setSessionSiteKey,
	setSessionUserId,
} from '../../utils/agent-session';
import AgentsManager from '../agents-manager';
import type { AgentsManagerProps } from '../agents-manager';

const mockAgentManager = {
	hasAgent: vi.fn( () => true ),
	abortCurrentRequest: vi.fn(),
	removeAgent: vi.fn(),
	getAgentSessionId: vi.fn< ( ...args: [] ) => string | null >(),
};
let mockIsOpen = true;
let mockHasAiChatEntry = false;
let mockIsStoreReady = true;
let mockIsWebMcpDisabled = false;
let mockAgentDockCatchAll = false;
let mockAgentConfig = { agentId: 'wp-orchestrator' };
const mockCreateAgentConfig = vi.fn(
	async ( { sessionId, agentId }: { sessionId: string; agentId: string } ) => ( {
		agentId,
		sessionId,
	} )
);

// Packages that Jest can't resolve in this environment
vi.mock( '@automattic/agenttic-client', () => ( { getAgentManager: () => mockAgentManager } ) );
vi.mock( '@automattic/data-stores', () => ( {} ) );

// Simulate `store` ready so the component renders
vi.mock( '@wordpress/data', () => ( {
	useSelect: () => ( {
		hasLoaded: mockIsStoreReady,
		isOpen: mockIsOpen,
		isWebMcpDisabled: mockIsWebMcpDisabled,
	} ),
} ) );
vi.mock( '../../hooks/use-has-ai-chat-entry-button', () => ( {
	__esModule: true,
	default: () => mockHasAiChatEntry,
} ) );
vi.mock( '@tanstack/react-query', () => ( {
	QueryClient: vi.fn(),
	QueryClientProvider: ( { children }: { children: React.ReactNode } ) => children,
} ) );

vi.mock( '../../stores', () => ( { AGENTS_MANAGER_STORE: 'agents-manager' } ) );
vi.mock( '../../utils/create-agent-config', () => ( {
	createAgentConfig: ( options: { sessionId: string; agentId: string } ) =>
		mockCreateAgentConfig( options ),
} ) );
vi.mock( '../../hooks/use-agent-config', () => ( {
	useAgentConfig: () => mockAgentConfig,
} ) );
const mockUseWebMcpTools = vi.fn();
vi.mock( '../../hooks/use-webmcp-tools', () => ( {
	__esModule: true,
	default: ( options: { scope: string } ) => mockUseWebMcpTools( options ),
} ) );
vi.mock( '../../hooks/use-open-chat-url-param', () => ( {
	useOpenChatUrlParam: () => true,
} ) );
vi.mock( '../../utils/load-external-providers', () => ( {
	loadExternalProviders: async () => ( {
		providerIds: [],
	} ),
} ) );
vi.mock( '../../hooks/use-empty-view-suggestions', () => ( {
	useEmptyViewSuggestions: () => [],
} ) );
vi.mock( '../agent-dock', async () => {
	const { useAgentsManagerContext } =
		await vi.importActual< typeof import( '../../contexts' ) >( '../../contexts' );
	const { Navigate, Route, Routes, useNavigate } =
		await vi.importActual< typeof import( 'react-router-dom' ) >( 'react-router-dom' );
	function MockAgentDock() {
		const { agentConfig } = useAgentsManagerContext();
		const navigate = useNavigate();
		const dock = (
			<>
				<div data-testid="published-session">{ agentConfig?.sessionId ?? '' }</div>
				<button onClick={ () => navigate( '/history' ) }>go-history</button>
				<button onClick={ () => navigate( '/chat' ) }>go-chat</button>
				<button onClick={ () => navigate( '/chat', { state: { isNewChat: true } } ) }>
					go-new-chat
				</button>
			</>
		);

		if ( mockAgentDockCatchAll ) {
			return (
				<Routes>
					<Route path="/chat" element={ dock } />
					<Route path="*" element={ <Navigate to="/chat" replace /> } />
				</Routes>
			);
		}

		return dock;
	}
	return { __esModule: true, default: MockAgentDock };
} );

const user = ( ID: number ) => ( { ID } ) as AgentsManagerProps[ 'currentUser' ];

function manager( siteId: number ) {
	return (
		<AgentsManager
			sectionName="wp-admin"
			site={ { ID: siteId, domain: 'example.com' } }
			currentSiteId={ siteId }
		/>
	);
}

describe( 'AgentSetup', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockAgentManager.hasAgent.mockReturnValue( true );
		// The live agent follows the tab's session unless a test says otherwise.
		mockAgentManager.getAgentSessionId.mockImplementation( () => getSessionId() || null );
		mockIsOpen = true;
		mockHasAiChatEntry = false;
		mockIsStoreReady = true;
		mockIsWebMcpDisabled = false;
		mockAgentDockCatchAll = false;
		mockAgentConfig = { agentId: 'wp-orchestrator' };
		sessionStorage.clear();
		document.body.className = '';
		window.history.replaceState( {}, '', '/' );
		delete ( globalThis as { agentsManagerData?: unknown } ).agentsManagerData;
		setSessionSiteKey( 'no-site' );
		setSessionUserId( undefined );
	} );

	it( 'does not re-initialize while the chat view stays shown', async () => {
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		// The server assigns a session mid-conversation: the config's callback
		// saves it, without any navigation.
		saveSessionId( 'session-live' );

		rerender( manager( 111 ) );

		await act( async () => {} );
		expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'keeps the WebMCP tools when the editor opens another page', async () => {
		window.history.replaceState( {}, '', '/wp-admin/site-editor.php?p=%2Fpage%2F1' );
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		window.history.replaceState( {}, '', '/wp-admin/site-editor.php?p=%2Fpage%2F2' );
		rerender( manager( 111 ) );

		const scopes = mockUseWebMcpTools.mock.calls.map( ( [ { scope } ] ) => scope );
		expect( new Set( scopes ).size ).toBe( 1 );
	} );

	it( 'turns off the WebMCP tools when the user turned them off', async () => {
		mockIsWebMcpDisabled = true;
		render( manager( 111 ) );

		await waitFor( () =>
			expect( mockUseWebMcpTools ).toHaveBeenCalledWith(
				expect.objectContaining( { isDisabled: true } )
			)
		);
	} );

	it( 'prefers the URL session over the stored session', async () => {
		mockAgentDockCatchAll = true;
		document.body.className = 'site-editor-php';
		saveSessionId( 'stored-session', undefined, '111' );
		const onPopState = vi.fn();
		window.addEventListener( 'popstate', onPopState );
		window.history.replaceState(
			{ canvas: 'edit' },
			'',
			'/?canvas=edit&wp-agent-chat=url-session'
		);

		render( manager( 111 ) );

		await waitFor( () =>
			expect( mockCreateAgentConfig ).toHaveBeenCalledWith(
				expect.objectContaining( { sessionId: 'url-session' } )
			)
		);
		expect( getSessionId( undefined, '111' ) ).toBe( 'url-session' );
		expect( new URLSearchParams( window.location.search ).has( 'wp-agent-chat' ) ).toBe( false );
		expect( window.location.search ).toBe( '?canvas=edit' );
		expect( window.history.state ).toEqual( { canvas: 'edit' } );
		expect( onPopState ).toHaveBeenCalledTimes( 1 );
		window.removeEventListener( 'popstate', onPopState );
	} );

	it( 'does not emit popstate outside the Site Editor', async () => {
		const onPopState = vi.fn();
		window.addEventListener( 'popstate', onPopState );
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session' );

		render( manager( 111 ) );

		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( onPopState ).not.toHaveBeenCalled();
		window.removeEventListener( 'popstate', onPopState );
	} );

	it( 'captures the initial session before the store is ready', async () => {
		mockIsStoreReady = false;
		mockAgentManager.hasAgent.mockReturnValue( false );
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session' );

		const { rerender } = render( manager( 111 ) );

		await waitFor( () => expect( window.location.search ).toBe( '' ) );
		expect( mockCreateAgentConfig ).not.toHaveBeenCalled();

		window.history.replaceState( {}, '', '/?canvas=edit' );
		mockIsStoreReady = true;
		rerender( manager( 111 ) );

		await waitFor( () =>
			expect( mockCreateAgentConfig ).toHaveBeenCalledWith(
				expect.objectContaining( {
					agentId: 'wp-orchestrator',
					sessionId: 'url-session',
				} )
			)
		);
		expect( getSessionId( 'wp-orchestrator', '111' ) ).toBe( 'url-session' );
		expect( window.location.search ).toBe( '?canvas=edit' );
		expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'does not reuse the initial session for a later new chat', async () => {
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session' );

		render( manager( 111 ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );
		expect( getSessionId( undefined, '111' ) ).toBe( 'url-session' );

		fireEvent.click( screen.getByText( 'go-new-chat' ) );

		await waitFor( () => expect( getSessionId( undefined, '111' ) ).toBe( 'fake-uuid' ) );
	} );

	it( 'resumes a session handed off for this site', async () => {
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session&wp-agent-site=111' );

		render( manager( 111 ) );

		await waitFor( () =>
			expect( mockCreateAgentConfig ).toHaveBeenCalledWith(
				expect.objectContaining( { sessionId: 'url-session' } )
			)
		);
		expect( getSessionId( undefined, '111' ) ).toBe( 'url-session' );
		expect( window.location.search ).toBe( '' );
	} );

	it( 'keeps a session handed off for another site until that site is reached', async () => {
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session&wp-agent-site=222' );

		const { rerender } = render( manager( 111 ) );

		// Site 111 starts its own chat rather than the one handed off for 222.
		await waitFor( () =>
			expect( mockCreateAgentConfig ).toHaveBeenCalledWith(
				expect.objectContaining( { sessionId: 'fake-uuid' } )
			)
		);
		expect( getSessionId( undefined, '222' ) ).toBe( 'url-session' );
		mockAgentManager.removeAgent.mockImplementation( () => {
			mockAgentManager.hasAgent.mockReturnValue( false );
		} );

		rerender( manager( 222 ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'url-session' } )
		);
	} );

	it( 'ignores a handed-off session for a surface-bound agent', async () => {
		mockAgentConfig = { agentId: 'custom-agent' };
		window.history.replaceState( {}, '', '/?wp-agent-chat=url-session&wp-agent-site=111' );

		render( manager( 111 ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );
		expect( mockCreateAgentConfig ).toHaveBeenCalledWith(
			expect.objectContaining( { sessionId: '' } )
		);
		expect( getSessionId( 'custom-agent', '111' ) ).toBe( '' );
		expect( window.location.search ).toBe( '' );
	} );

	it( 'aligns the config with the stored session when leaving the chat view', async () => {
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		saveSessionId( 'session-live' );
		rerender( manager( 111 ) );

		await act( async () => {} );
		expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 );

		fireEvent.click( screen.getByText( 'go-history' ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'session-live' } )
		);
	} );

	it( 'does not re-initialize when returning with an aligned config', async () => {
		render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		saveSessionId( 'session-live' );

		fireEvent.click( screen.getByText( 'go-history' ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );

		fireEvent.click( screen.getByText( 'go-chat' ) );

		await act( async () => {} );
		expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 );
		expect( screen.getByTestId( 'published-session' ).textContent ).toBe( 'session-live' );
	} );

	it( 'clears the session and recreates the agent on a new chat', async () => {
		render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		saveSessionId( 'session-live' );
		mockAgentManager.removeAgent.mockImplementation( () => {
			mockAgentManager.hasAgent.mockReturnValue( false );
			return true;
		} );

		fireEvent.click( screen.getByText( 'go-new-chat' ) );

		await waitFor( () => expect( mockAgentManager.removeAgent ).toHaveBeenCalled() );
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
		// The orchestrator mints the new chat's session id up front.
		await waitFor( () => expect( getSessionId() ).toBe( 'fake-uuid' ) );

		// A fresh config must publish even though it matches the new session,
		// or `useAgentChat` never recreates the removed agent.
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'fake-uuid' } )
		);
	} );

	it( 're-initializes when the agent no longer exists', async () => {
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		// A discarded agent must always be re-created, even while the chat
		// view stays shown.
		saveSessionId( 'session-live' );
		mockAgentManager.hasAgent.mockReturnValue( false );

		rerender( manager( 111 ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'session-live' } )
		);
	} );

	it( 'realigns when the chat is closed and reopened without a route change', async () => {
		mockHasAiChatEntry = true;
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		saveSessionId( 'session-live' );

		mockIsOpen = false;
		rerender( manager( 111 ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'session-live' } )
		);

		mockIsOpen = true;
		rerender( manager( 111 ) );

		await act( async () => {} );
		expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'realigns on returning to the chat view when the alignment was superseded', async () => {
		render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		saveSessionId( 'session-live' );

		let resolveAlignment!: () => void;
		mockCreateAgentConfig.mockImplementationOnce(
			( { sessionId, agentId }: { sessionId: string; agentId: string } ) =>
				new Promise( ( resolve ) => {
					resolveAlignment = () => resolve( { agentId, sessionId } );
				} )
		);

		fireEvent.click( screen.getByText( 'go-history' ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );

		fireEvent.click( screen.getByText( 'go-chat' ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 3 ) );
		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'session-live' } )
		);

		act( () => resolveAlignment() );
		await act( async () => {} );

		expect( screen.getByTestId( 'published-session' ).textContent ).toBe( 'session-live' );
	} );

	it( 'stops the previous reply before loading a conversation selected from the history view', async () => {
		render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		fireEvent.click( screen.getByText( 'go-history' ) );

		// `AgentDock` saves the selection first; the agent still runs the previous chat.
		mockAgentManager.getAgentSessionId.mockReturnValue( 'session-previous' );
		saveSessionId( 'session-selected' );
		fireEvent.click( screen.getByText( 'go-chat' ) );

		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 2 ) );

		expect( mockCreateAgentConfig ).toHaveBeenLastCalledWith(
			expect.objectContaining( { sessionId: 'session-selected' } )
		);
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
		expect( mockAgentManager.removeAgent.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			mockCreateAgentConfig.mock.invocationCallOrder[ 1 ]
		);
	} );

	it( 'keeps the running reply when the same conversation is selected again', async () => {
		render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		fireEvent.click( screen.getByText( 'go-history' ) );
		saveSessionId( getSessionId() );
		fireEvent.click( screen.getByText( 'go-chat' ) );

		await act( async () => {} );

		expect( mockAgentManager.abortCurrentRequest ).not.toHaveBeenCalled();
		expect( mockAgentManager.removeAgent ).not.toHaveBeenCalled();
	} );

	it( 'ignores a superseded initialization that resolves after a site switch', async () => {
		setSessionSiteKey( '111' );
		saveSessionId( 'session-a' );
		setSessionSiteKey( '222' );
		saveSessionId( 'session-b' );

		let resolveSiteA!: () => void;
		mockCreateAgentConfig.mockImplementationOnce(
			( { sessionId, agentId }: { sessionId: string; agentId: string } ) =>
				new Promise( ( resolve ) => {
					resolveSiteA = () => resolve( { agentId, sessionId } );
				} )
		);

		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		rerender( manager( 222 ) );

		await waitFor( () =>
			expect( screen.getByTestId( 'published-session' ).textContent ).toBe( 'session-b' )
		);

		act( () => resolveSiteA() );
		await act( async () => {} );

		expect( screen.getByTestId( 'published-session' ).textContent ).toBe( 'session-b' );
	} );

	it( 'discards the agent when the session scope changes without a site change', async () => {
		const site = { ID: 111, domain: 'example.com' };
		const { rerender } = render(
			<AgentsManager sectionName="wp-admin" site={ site } currentSiteId={ 111 } />
		);
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		mockAgentManager.hasAgent.mockReturnValue( true );

		rerender( <AgentsManager sectionName="wp-admin" site={ site } currentSiteId={ undefined } /> );

		await waitFor( () => expect( mockAgentManager.removeAgent ).toHaveBeenCalled() );
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
	} );

	// A logout and login in the same tab keeps the agent alive: without this the
	// previous account's streaming response writes into the new account's session.
	it( 'discards the agent when the user changes on the same site', async () => {
		const site = { ID: 111, domain: 'example.com' };
		const { rerender } = render(
			<AgentsManager
				sectionName="wp-admin"
				site={ site }
				currentSiteId={ 111 }
				currentUser={ user( 101 ) }
			/>
		);
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		mockAgentManager.hasAgent.mockReturnValue( true );

		rerender(
			<AgentsManager
				sectionName="wp-admin"
				site={ site }
				currentSiteId={ 111 }
				currentUser={ user( 202 ) }
			/>
		);

		await waitFor( () => expect( mockAgentManager.removeAgent ).toHaveBeenCalled() );
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
	} );

	it( 'discards the previous agent when remounting on a different site', async () => {
		const { unmount } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		// Hosts drop the whole tree on some routes; the agent manager outlives it.
		unmount();
		mockAgentManager.hasAgent.mockReturnValue( true );

		render( manager( 222 ) );

		await waitFor( () => expect( mockAgentManager.removeAgent ).toHaveBeenCalled() );
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
	} );

	it( 'discards the previous agent on a site switch', async () => {
		const { rerender } = render( manager( 111 ) );
		await waitFor( () => expect( mockCreateAgentConfig ).toHaveBeenCalledTimes( 1 ) );

		mockAgentManager.hasAgent.mockReturnValue( true );

		rerender( manager( 222 ) );

		await waitFor( () => expect( mockAgentManager.removeAgent ).toHaveBeenCalled() );
		expect( mockAgentManager.abortCurrentRequest ).toHaveBeenCalled();
	} );
} );
