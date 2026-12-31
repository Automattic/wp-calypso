import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { type Mock, vi } from 'vitest';
import { markActionOrigin, takeActionOrigin } from '../../utils/action-origin';
import { getSessionId } from '../../utils/agent-session';
import { setLoadedProviderIds } from '../../utils/loaded-provider-ids';
import { recordAgentsManagerTracksEvent, recordBigSkyTracksEvent } from '../../utils/tracks';
import AgentDock from '../agent-dock';
import type { AgentsManagerContextType } from '../../contexts';

const mockSetIsOpen = vi.fn();
const mockSetIsDocked = vi.fn();
const mockSetIsMinimized = vi.fn();
const mockSetIsSplitScreen = vi.fn();
const mockUseAgentLayoutManager = vi.fn();
const mockResumeChat = vi.fn();
const mockCloseSidebar = vi.fn();
const mockUseRaiseOnFocus = vi.fn();
const mockPortalNode = document.createElement( 'div' );
let mockLayoutIsDocked = false;
// Overrides the layout mock's `canDock` (which otherwise follows
// `mockLayoutIsDocked`) so floating-but-dockable states are testable.
let mockCanDock: boolean | null = null;
let mockContext: Partial< AgentsManagerContextType > = {};
let mockAgentsManagerState: {
	isOpen?: boolean;
	isDocked?: boolean;
	isMinimized?: boolean;
	isSplitScreen?: boolean;
} = { isOpen: true, isDocked: false };
let mockHasAdminBar = false;

vi.mock( '@automattic/agenttic-client', () => ( {} ) );
vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		setIsOpen: mockSetIsOpen,
		setIsDocked: mockSetIsDocked,
		setIsMinimized: mockSetIsMinimized,
		setIsSplitScreen: mockSetIsSplitScreen,
	} ),
	useSelect: () => mockAgentsManagerState,
} ) );
vi.mock( '@wordpress/i18n', () => ( { __: ( text: string ) => text } ) );
vi.mock( '@wordpress/icons', () => ( {
	backup: 'backup',
	cog: 'cog',
	columns: 'columns',
	comment: 'comment',
	drawerRight: 'drawerRight',
	heading: 'heading',
} ) );
vi.mock( '../../contexts', () => ( {
	useAgentsManagerContext: () => mockContext,
} ) );
vi.mock( '../../utils/tracks', () => ( {
	recordBigSkyTracksEvent: vi.fn(),
	recordAgentsManagerTracksEvent: vi.fn(),
} ) );
vi.mock( '../../hooks/use-admin-bar-integration', () => ( {
	__esModule: true,
	default: () => mockHasAdminBar,
} ) );
vi.mock( '../../hooks/use-agent-layout-manager', () => ( {
	default: ( options: unknown ) => {
		mockUseAgentLayoutManager( options );
		return {
			isDocked: mockLayoutIsDocked,
			isSidebarOpen: mockLayoutIsDocked && mockAgentsManagerState.isOpen !== false,
			canDock: mockCanDock ?? mockLayoutIsDocked,
			dock: vi.fn(),
			undock: vi.fn(),
			openSidebar: vi.fn(),
			closeSidebar: mockCloseSidebar,
			portalNode: mockPortalNode,
			createAgentPortal: ( children: React.ReactNode ) => children,
		};
	},
} ) );
vi.mock( '../../hooks/use-raise-on-focus', () => ( {
	__esModule: true,
	default: ( node: HTMLElement | null, isOpen: boolean ) => mockUseRaiseOnFocus( node, isOpen ),
} ) );
vi.mock( '../../hooks/custom-actions', () => ( {
	useSetupCustomActions: () => {},
} ) );
vi.mock( '../../stores', () => ( { AGENTS_MANAGER_STORE: 'agents-manager' } ) );
vi.mock( '../agent-dock/style.scss', () => ( {} ) );
vi.mock( '../editor-ai-chat-button', () => ( {
	__esModule: true,
	default: () => null,
} ) );
const mockEditorHistoryBridge = vi.fn( () => null );
vi.mock( '../editor-history-bridge', () => ( {
	__esModule: true,
	default: mockEditorHistoryBridge,
} ) );
vi.mock( '../orchestrator-chat', () => ( {
	__esModule: true,
	default: ( {
		chatHeaderOptions,
		isOpen,
		onExpand,
		onClose,
	}: {
		chatHeaderOptions: { title: string; onClick?: () => void; isDisabled?: boolean }[][];
		isOpen: boolean;
		onExpand: () => void;
		onClose: () => void;
	} ) => (
		<div data-testid="orchestrator-chat" data-chat-open={ String( isOpen ) }>
			{ chatHeaderOptions.map( ( group, groupIndex ) =>
				group.map( ( option ) => (
					<button
						key={ option.title }
						type="button"
						data-group={ groupIndex }
						onClick={ option.onClick }
						disabled={ option.isDisabled }
					>
						{ option.title }
					</button>
				) )
			) }
			<button onClick={ onExpand }>Expand chat</button>
			<button onClick={ onClose }>Close chat</button>
		</div>
	),
} ) );

vi.mock( '../zendesk-chat', () => ( {
	__esModule: true,
	default: ( { onExpand }: { onExpand: () => void } ) => {
		return (
			<div data-testid="zendesk-chat">
				Zendesk chat
				<button onClick={ onExpand }>Expand Zendesk</button>
			</div>
		);
	},
} ) );
vi.mock( '../agent-history', () => ( {
	__esModule: true,
	default: ( {
		onExpand,
		onSelectConversation,
		chatHeaderOptions,
	}: {
		onExpand: () => void;
		onSelectConversation: ( conversation: { session_id: string } ) => void;
		chatHeaderOptions: { title: string; onClick?: () => void; isDisabled?: boolean }[][];
	} ) => (
		<div data-testid="agent-history">
			History
			{ chatHeaderOptions.flat().map( ( option ) => (
				<button key={ option.title } onClick={ option.onClick } disabled={ option.isDisabled }>
					{ option.title }
				</button>
			) ) }
			<button onClick={ onExpand }>Expand history</button>
			<button onClick={ () => onSelectConversation( { session_id: 'conversation-session-id' } ) }>
				Select conversation
			</button>
		</div>
	),
} ) );
vi.mock( '../support-guide', () => ( {
	__esModule: true,
	default: () => <div data-testid="support-guide">Support guide</div>,
} ) );

const mockRecordAgentsManagerTracksEvent = recordAgentsManagerTracksEvent as Mock;
const mockRecordBigSkyTracksEvent = recordBigSkyTracksEvent as Mock;

function LocationProbe() {
	const { pathname, state } = useLocation();
	return (
		<div data-testid="location" data-is-new-chat={ String( !! state?.isNewChat ) }>
			{ pathname }
		</div>
	);
}

function renderAgentDock(
	initialEntry = '/chat',
	props: React.ComponentProps< typeof AgentDock > = {}
) {
	return render(
		<MemoryRouter initialEntries={ [ initialEntry ] }>
			<AgentDock { ...props } />
			<LocationProbe />
		</MemoryRouter>
	);
}

// A regular (non-reader) agent running in wp-admin.
function useWpAdminAgent() {
	mockContext = {
		siteKey: 'site-1',
		sectionName: 'wp-admin',
		agentConfig: {
			agentId: 'wp-orchestrator',
		},
		getTabSessionId: () => 'session-123',
		resumeChat: mockResumeChat,
		zendeskConversationTags: [],
	} as unknown as Partial< AgentsManagerContextType >;
}

describe( 'AgentDock', () => {
	beforeEach( () => {
		delete window.__agentsManagerConfig;
		vi.clearAllMocks();
		window.history.replaceState( {}, '', '/wp-admin/index.php' );
		setLoadedProviderIds( undefined );
		takeActionOrigin( 'open' );
		takeActionOrigin( 'send' );
		mockHasAdminBar = false;
		mockLayoutIsDocked = false;
		mockCanDock = null;
		delete ( globalThis as { agentsManagerData?: unknown } ).agentsManagerData;
		mockAgentsManagerState = { isOpen: true, isDocked: false };
		mockContext = {
			siteKey: 'site-1',
			sectionName: 'reader-chat',
			agentConfig: {
				agentId: 'reader-chat',
			},
			getTabSessionId: () => 'session-123',
			resumeChat: mockResumeChat,
			zendeskConversationTags: [],
		} as unknown as Partial< AgentsManagerContextType >;
	} );

	it( 'hides the chat when closed if the WP admin bar trigger is present', () => {
		useWpAdminAgent();
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: false, isDocked: false };

		renderAgentDock();

		expect( screen.queryByTestId( 'orchestrator-chat' ) ).toBeNull();
	} );

	it( 'mounts the editor history bridge in the site editor, with the chat closed too', async () => {
		useWpAdminAgent();
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: false, isDocked: false };
		window.history.replaceState( {}, '', '/wp-admin/site-editor.php' );

		renderAgentDock();

		await waitFor( () => expect( mockEditorHistoryBridge ).toHaveBeenCalled() );
	} );

	it( 'does not mount the editor history bridge outside the site editor', async () => {
		useWpAdminAgent();

		renderAgentDock();

		// The lazy chunk resolves in a microtask — flush before asserting absence.
		await act( () => Promise.resolve() );
		expect( mockEditorHistoryBridge ).not.toHaveBeenCalled();
	} );

	it( 'shows the chat when open with the WP admin bar trigger present', () => {
		// `beforeEach` already sets the open state.
		useWpAdminAgent();
		mockHasAdminBar = true;

		renderAgentDock();

		expect( screen.getByTestId( 'orchestrator-chat' ) ).toBeTruthy();
	} );

	it( 'keeps the chat mounted when closed without the WP admin bar trigger', () => {
		useWpAdminAgent();
		mockAgentsManagerState = { isOpen: false, isDocked: false };

		renderAgentDock();

		expect( screen.getByTestId( 'orchestrator-chat' ) ).toBeTruthy();
	} );

	it( 'shows the minimized bar (chat not expanded) when minimized with the WP admin bar trigger', () => {
		useWpAdminAgent();
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };

		renderAgentDock();

		expect( screen.getByTestId( 'orchestrator-chat' ).dataset.chatOpen ).toBe( 'false' );
	} );

	it( 'ignores the minimized state without the WP admin bar trigger', () => {
		useWpAdminAgent();
		mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };

		renderAgentDock();

		expect( screen.getByTestId( 'orchestrator-chat' ).dataset.chatOpen ).toBe( 'true' );
	} );

	it( 'keeps the chat history view when expanding from the minimized state', () => {
		useWpAdminAgent();
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };

		renderAgentDock( '/history' );
		fireEvent.click( screen.getByText( 'Expand history' ) );

		// Expanding restores the last view instead of jumping back to the chat.
		expect( mockResumeChat ).not.toHaveBeenCalled();
		expect( screen.getByTestId( 'location' ).textContent ).toBe( '/history' );
	} );

	it( 'keeps the current route when opening the docked sidebar', () => {
		useWpAdminAgent();

		renderAgentDock( '/history' );
		const { onOpenSidebar } = mockUseAgentLayoutManager.mock.calls.at( -1 )![ 0 ];
		act( () => onOpenSidebar() );

		// Opening the docked sidebar must not override the route the WP admin bar chose.
		expect( screen.getByTestId( 'location' ).textContent ).toBe( '/history' );
	} );

	it( 'keeps a non-dismissible chat expanded when the saved state is closed and minimized', () => {
		useWpAdminAgent();
		window.__agentsManagerConfig = { chatPresentation: { dismissible: false } };
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: false, isDocked: false, isMinimized: true };
		renderAgentDock();
		expect( mockUseAgentLayoutManager ).toHaveBeenCalledWith(
			expect.objectContaining( { defaultOpen: true } )
		);
		fireEvent.click( screen.getByText( 'Close chat' ) );
		expect( mockSetIsOpen ).not.toHaveBeenCalled();
		delete window.__agentsManagerConfig;
	} );

	it( 'clears the minimized flag when the entry button disappears mid-session', () => {
		useWpAdminAgent();
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };

		const { rerender } = renderAgentDock();
		expect( mockSetIsMinimized ).not.toHaveBeenCalled();

		mockHasAdminBar = false;
		rerender(
			<MemoryRouter initialEntries={ [ '/chat' ] }>
				<AgentDock />
				<LocationProbe />
			</MemoryRouter>
		);

		expect( mockSetIsMinimized ).toHaveBeenCalledWith( false );
	} );

	it( 'keeps the /post viewer available without the WP admin bar trigger', () => {
		// `/post` is opened from in-chat links and sources, so it must not depend
		// on the admin bar.
		useWpAdminAgent();

		renderAgentDock( '/post' );

		expect( screen.getByTestId( 'support-guide' ) ).toBeInTheDocument();
	} );

	it( 'keeps the Zendesk conversation when expanding from the minimized state', () => {
		useWpAdminAgent();
		setLoadedProviderIds( [ 'woocommerce-ai' ] );
		mockHasAdminBar = true;
		mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };

		renderAgentDock( '/zendesk' );
		fireEvent.click( screen.getByText( 'Expand Zendesk' ) );

		expect( screen.getByTestId( 'location' ).textContent ).toBe( '/zendesk' );
	} );

	it( 'does not register the Zendesk route without the Woo AI provider', () => {
		useWpAdminAgent();

		renderAgentDock( '/zendesk' );

		expect( screen.queryByTestId( 'zendesk-chat' ) ).not.toBeInTheDocument();
		expect( screen.getByTestId( 'location' ).textContent ).toBe( '/chat' );
	} );

	it( 'opens Reader Chat without saving shared Agents Manager state', () => {
		mockAgentsManagerState = { isOpen: false, isDocked: false };
		renderAgentDock();

		fireEvent.click( screen.getByText( 'Expand chat' ) );

		expect( mockSetIsOpen ).toHaveBeenCalledWith( true, false );
	} );

	it( 'forces Reader Chat to render undocked even if shared state is docked', () => {
		renderAgentDock();

		expect( mockUseAgentLayoutManager ).toHaveBeenCalledWith(
			expect.objectContaining( { defaultDocked: false } )
		);
	} );

	it( 'fires only dock_back_button_click when closing while undocked', () => {
		useWpAdminAgent();
		mockLayoutIsDocked = false;

		renderAgentDock();
		fireEvent.click( screen.getByText( 'Close chat' ) );

		// Undocked close collapses the floating panel and tracks the back button.
		expect( mockRecordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_dock_back_button_click'
		);
		expect( mockRecordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_sidebar_close_click'
		);
		expect( mockCloseSidebar ).not.toHaveBeenCalled();
		expect( mockSetIsOpen ).toHaveBeenCalledWith( false, true );
	} );

	it( 'collapses the sidebar without dock_back_button_click when closing while docked', () => {
		useWpAdminAgent();
		mockLayoutIsDocked = true;

		renderAgentDock();
		fireEvent.click( screen.getByText( 'Close chat' ) );

		// Docked close goes through closeSidebar, which fires sidebar_close_click
		// via onCloseSidebar — so dock_back_button_click must not fire here.
		expect( mockCloseSidebar ).toHaveBeenCalledTimes( 1 );
		expect( mockRecordBigSkyTracksEvent ).not.toHaveBeenCalledWith(
			'jetpack_big_sky_dock_back_button_click'
		);
	} );

	it( 'opens regular agents and saves shared Agents Manager state', () => {
		useWpAdminAgent();
		mockAgentsManagerState = { isOpen: false, isDocked: false };

		renderAgentDock();

		fireEvent.click( screen.getByText( 'Expand chat' ) );

		expect( mockSetIsOpen ).toHaveBeenCalledWith( true, true );
	} );

	it( 'offers View history in More Options after New chat', () => {
		useWpAdminAgent();

		renderAgentDock();

		const options = within( screen.getByTestId( 'orchestrator-chat' ) ).getAllByRole( 'button' );

		expect( options[ 0 ] ).toHaveTextContent( 'New chat' );
		expect( options[ 1 ] ).toHaveTextContent( 'View history' );
	} );

	it( 'omits View history from More Options on reader chat', () => {
		renderAgentDock();

		expect( screen.queryByText( 'View history' ) ).toBeNull();
	} );

	it( 'omits View history from More Options while on the history view', () => {
		useWpAdminAgent();

		renderAgentDock( '/history' );

		expect( screen.getByText( 'New chat' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'View history' ) ).toBeNull();
	} );

	it( 'dual-fires the Agents Manager and Big Sky events for New chat', () => {
		useWpAdminAgent();

		renderAgentDock( '/history' );
		fireEvent.click( screen.getByText( 'New chat' ) );

		expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_ai_chat_more_options_click',
			{
				menu_item: 'reset_chat',
			}
		);
		expect( mockRecordBigSkyTracksEvent ).toHaveBeenCalledWith(
			'jetpack_big_sky_ai_chat_more_options_click',
			{
				type: 'reset_chat',
			}
		);
		expect( screen.getByTestId( 'location' ) ).toHaveTextContent( '/chat' );
		expect( screen.getByTestId( 'location' ) ).toHaveAttribute( 'data-is-new-chat', 'true' );
	} );

	it( 'does not treat the initial fallback as a new chat', () => {
		useWpAdminAgent();

		renderAgentDock( '/' );

		expect( screen.getByTestId( 'location' ) ).toHaveTextContent( '/chat' );
		expect( screen.getByTestId( 'location' ) ).toHaveAttribute( 'data-is-new-chat', 'false' );
	} );

	it( 'offers the guidelines and settings items when wp-admin injects the site', () => {
		useWpAdminAgent();
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
			site: { domain: 'example.com' },
			isWpcomPlatform: true,
		};

		renderAgentDock();

		expect( screen.getByText( 'Knowledge and memory' ) ).toBeInTheDocument();
		expect( screen.getByText( 'AI Agent settings' ) ).toBeInTheDocument();
	} );

	it( 'omits the settings item on non-WordPress.com-hosted sites', () => {
		useWpAdminAgent();
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
			site: { domain: 'example.com' },
		};

		renderAgentDock();

		expect( screen.getByText( 'Knowledge and memory' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'AI Agent settings' ) ).toBeNull();
	} );

	it( 'omits the guidelines item when the site has no Guidelines page', () => {
		useWpAdminAgent();
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
			site: { domain: 'example.com' },
			isWpcomPlatform: true,
			hasGuidelines: false,
		};

		renderAgentDock();

		expect( screen.queryByText( 'Knowledge and memory' ) ).toBeNull();
		expect( screen.getByText( 'AI Agent settings' ) ).toBeInTheDocument();
	} );

	it( 'omits the guidelines and settings items without the injected site', () => {
		useWpAdminAgent();

		renderAgentDock();

		expect( screen.queryByText( 'Knowledge and memory' ) ).toBeNull();
		expect( screen.queryByText( 'AI Agent settings' ) ).toBeNull();
	} );

	it( 'navigates to history from More Options', () => {
		useWpAdminAgent();

		renderAgentDock();
		fireEvent.click( screen.getByText( 'View history' ) );

		expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_ai_chat_more_options_click',
			{
				menu_item: 'view_history',
			}
		);
		expect( screen.getByTestId( 'location' ) ).toHaveTextContent( '/history' );
	} );

	it( 'selecting a past conversation saves it as the tab session and opens the chat', () => {
		sessionStorage.clear();
		useWpAdminAgent();

		renderAgentDock();
		fireEvent.click( screen.getByText( 'View history' ) );
		fireEvent.click( screen.getByText( 'Select conversation' ) );

		expect( getSessionId( undefined, 'site-1' ) ).toBe( 'conversation-session-id' );
		// Recorded after the session is saved, so it carries the resumed session's id.
		expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_history_conversation_selected',
			{ is_zendesk: false }
		);
		expect( screen.getByTestId( 'location' ) ).toHaveTextContent( '/chat' );
	} );

	it( 'opens the guidelines page from More Options', () => {
		useWpAdminAgent();
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
			site: { domain: 'example.com' },
		};
		const openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );

		renderAgentDock();
		fireEvent.click( screen.getByText( 'Knowledge and memory' ) );

		expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_ai_chat_more_options_click',
			{
				menu_item: 'knowledge_memory',
			}
		);
		expect( openSpy ).toHaveBeenCalledWith(
			'/wp-admin/options-general.php?page=guidelines-wp-admin',
			'_blank',
			'noopener,noreferrer'
		);

		openSpy.mockRestore();
	} );

	it( 'opens the AI Agent settings for the injected site', () => {
		useWpAdminAgent();
		( globalThis as { agentsManagerData?: unknown } ).agentsManagerData = {
			site: { domain: 'example.com' },
			isWpcomPlatform: true,
		};
		const openSpy = vi.spyOn( window, 'open' ).mockImplementation( () => null );

		renderAgentDock();
		fireEvent.click( screen.getByText( 'AI Agent settings' ) );

		expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_ai_chat_more_options_click',
			{
				menu_item: 'ai_agent_settings',
			}
		);
		expect( openSpy ).toHaveBeenCalledWith(
			'https://my.wordpress.com/sites/example.com/settings/ai-tools',
			'_blank',
			'noopener,noreferrer'
		);

		openSpy.mockRestore();
	} );

	it( 'offers Switch to floating behind the divider while docked', () => {
		useWpAdminAgent();
		mockLayoutIsDocked = true;

		renderAgentDock();

		expect( screen.getByText( 'New chat' ) ).toHaveAttribute( 'data-group', '0' );
		expect( screen.getByText( 'Switch to floating' ) ).toHaveAttribute( 'data-group', '1' );
		expect( screen.queryByText( 'Switch to sidebar' ) ).toBeNull();
	} );

	it( 'offers Switch to sidebar while floating and docking is available', () => {
		useWpAdminAgent();
		mockCanDock = true;

		renderAgentDock();

		expect( screen.getByText( 'Switch to sidebar' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Switch to floating' ) ).toBeNull();
	} );

	it( 'omits the switch options on reader chat', () => {
		mockLayoutIsDocked = true;

		renderAgentDock();

		expect( screen.queryByText( 'Switch to floating' ) ).toBeNull();
		expect( screen.queryByText( 'Switch to sidebar' ) ).toBeNull();
	} );

	it.each( [
		{ state: 'open', isOpen: true, node: mockPortalNode, isChatOpen: true },
		{
			state: 'minimized',
			isOpen: true,
			isMinimized: true,
			node: mockPortalNode,
			isChatOpen: false,
		},
		{ state: 'hidden', isOpen: false, node: null, isChatOpen: false },
		{ state: 'docked', isOpen: true, isLayoutDocked: true, node: null, isChatOpen: true },
	] )(
		'gives `useRaiseOnFocus` the node only while the chat floats and shows ($state)',
		( { isOpen, isMinimized = false, isLayoutDocked = false, node, isChatOpen } ) => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockLayoutIsDocked = isLayoutDocked;
			mockAgentsManagerState = { isOpen, isDocked: isLayoutDocked, isMinimized };

			renderAgentDock();

			expect( mockUseRaiseOnFocus ).toHaveBeenLastCalledWith( node, isChatOpen );
		}
	);

	it.each( [
		{
			isSplitScreen: false,
			label: 'Split screen sidebar',
			type: 'split_screen',
			nextState: true,
		},
		{
			isSplitScreen: true,
			label: 'Exit split screen',
			type: 'exit_split_screen',
			nextState: false,
		},
	] )(
		'tracks selecting $label from More Options',
		( { isSplitScreen, label, type, nextState } ) => {
			useWpAdminAgent();
			mockLayoutIsDocked = true;
			mockAgentsManagerState = {
				isOpen: true,
				isDocked: true,
				isSplitScreen,
			};

			renderAgentDock( '/chat', { capabilities: { supportsSplitScreen: true } } );
			fireEvent.click( screen.getByRole( 'button', { name: label } ) );

			expect( mockRecordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
				'calypso_agents_manager_ai_chat_more_options_click',
				{
					menu_item: type,
				}
			);
			expect( mockSetIsSplitScreen ).toHaveBeenCalledWith( nextState );
		}
	);

	describe( 'chat opened tracking', () => {
		const chatOpenedCalls = () =>
			mockRecordAgentsManagerTracksEvent.mock.calls.filter(
				( [ eventName ] ) => eventName === 'calypso_agents_manager_chat_opened'
			);

		const dock = () => (
			<MemoryRouter initialEntries={ [ '/chat' ] }>
				<AgentDock />
			</MemoryRouter>
		);

		it( 'records a restored open when the chat is already open on load', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;

			render( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: true, trigger: 'restored' } ],
			] );
		} );

		it( 'labels an open a host asked for through the actions bridge', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: false, isDocked: false };
			const { rerender } = render( dock() );

			markActionOrigin( 'open', 'host' );
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: false, trigger: 'host' } ],
			] );
		} );

		it( 'records an open each time the chat goes from closed to open', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: false, isDocked: false };
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );
			rerender( dock() );

			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: false, trigger: 'user' } ],
				[ 'calypso_agents_manager_chat_opened', { restored: false, trigger: 'user' } ],
			] );
		} );

		it( 'labels an expand from minimized that a host asked for', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };
			const { rerender } = render( dock() );

			expect( chatOpenedCalls() ).toEqual( [] );

			markActionOrigin( 'open', 'host' );
			mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: false };
			rerender( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: false, trigger: 'host' } ],
			] );
		} );

		it( 'consumes a leftover host mark on a restored open so the next open is not labelled host', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			markActionOrigin( 'open', 'host' );
			const { rerender } = render( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: true, trigger: 'restored' } ],
			] );

			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );

			expect( chatOpenedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_opened', { restored: true, trigger: 'restored' } ],
				[ 'calypso_agents_manager_chat_opened', { restored: false, trigger: 'user' } ],
			] );
		} );
	} );

	describe( 'chat closed tracking', () => {
		const chatClosedCalls = () =>
			mockRecordAgentsManagerTracksEvent.mock.calls.filter(
				( [ eventName ] ) => eventName === 'calypso_agents_manager_chat_closed'
			);

		const dock = () => (
			<MemoryRouter initialEntries={ [ '/chat' ] }>
				<AgentDock />
			</MemoryRouter>
		);

		it( 'records a close with the layout and who asked for it', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockLayoutIsDocked = true;
			mockAgentsManagerState = { isOpen: true, isDocked: true };
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: false, isDocked: true };
			rerender( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: true };
			rerender( dock() );
			markActionOrigin( 'close', 'host' );
			mockAgentsManagerState = { isOpen: false, isDocked: true };
			rerender( dock() );

			expect( chatClosedCalls() ).toEqual( [
				[ 'calypso_agents_manager_chat_closed', { docked: true, trigger: 'user' } ],
				[ 'calypso_agents_manager_chat_closed', { docked: true, trigger: 'host' } ],
			] );
		} );

		it( 'does not record a close when the chat is only minimized', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };
			rerender( dock() );

			expect( chatClosedCalls() ).toEqual( [] );
		} );
	} );

	describe( 'chat open and close window events', () => {
		const dock = () => (
			<MemoryRouter initialEntries={ [ '/chat' ] }>
				<AgentDock />
			</MemoryRouter>
		);

		const listen = ( eventName: string ) => {
			const details: unknown[] = [];
			const listener = ( event: Event ) => details.push( ( event as CustomEvent ).detail );
			window.addEventListener( eventName, listener );
			return {
				details,
				stop: () => window.removeEventListener( eventName, listener ),
			};
		};

		it( 'broadcasts each open with who asked for it', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			const opened = listen( 'agents-manager-chat-opened' );
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );
			markActionOrigin( 'open', 'host' );
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );

			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );
			opened.stop();

			expect( opened.details ).toEqual( [
				{ restored: true, trigger: 'restored' },
				{ restored: false, trigger: 'host' },
				{ restored: false, trigger: 'user' },
			] );
		} );

		it( 'broadcasts each close with who asked for it', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			const closed = listen( 'agents-manager-chat-closed' );
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: false };
			rerender( dock() );
			markActionOrigin( 'close', 'host' );
			mockAgentsManagerState = { isOpen: false, isDocked: false };
			rerender( dock() );
			closed.stop();

			expect( closed.details ).toEqual( [ { trigger: 'user' }, { trigger: 'host' } ] );
		} );

		it( 'does not broadcast a close when the chat is only minimized', () => {
			useWpAdminAgent();
			mockHasAdminBar = true;
			mockAgentsManagerState = { isOpen: true, isDocked: false };
			const closed = listen( 'agents-manager-chat-closed' );
			const { rerender } = render( dock() );

			mockAgentsManagerState = { isOpen: true, isDocked: false, isMinimized: true };
			rerender( dock() );
			closed.stop();

			expect( closed.details ).toEqual( [] );
		} );
	} );
} );
