import { act, fireEvent, render, screen } from '@testing-library/react';
import apiFetch from '@wordpress/api-fetch';
import { dispatch } from '@wordpress/data';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { useAiChatEntryState } from '../../hooks/use-ai-chat-entry-state';
import { ADMIN_BAR_AI_CHAT_BUTTON_ID } from '../../hooks/use-has-ai-chat-entry-button';
import { AGENTS_MANAGER_STORE } from '../../stores';
import { recordAgentsManagerTracksEvent } from '../../utils/tracks';
import { AgentTeaser } from '../teaser-dock';
import { TEASER_PENDING_CLASS, TeaserDock } from '../teaser-dock/teaser-dock';
import type { AgentTeaserData } from '../teaser-dock/types';
import type { AgentsManagerDispatch } from '@automattic/data-stores';

const TEASER: AgentTeaserData = {
	variation: 'wp_agent_promotion',
	upgradeUrl: 'https://wordpress.com/setup/plan-upgrade?x=1',
};

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn( () => Promise.resolve( {} ) ) } ) );
vi.mock( '../../contexts', () => ( {
	AgentsManagerContextProvider: ( { children }: { children: React.ReactNode } ) => children,
	useAgentsManagerContext: () => ( { sectionName: 'gutenberg-teaser' } ),
} ) );
vi.mock( '../../hooks/use-ai-chat-entry-state', () => ( { useAiChatEntryState: vi.fn() } ) );
vi.mock( '../../utils/tracks', () => ( {
	recordBigSkyTracksEvent: vi.fn(),
	recordAgentsManagerTracksEvent: vi.fn(),
} ) );
vi.mock( '../../hooks/use-admin-bar-integration', () => ( {
	__esModule: true,
	default: () => true,
} ) );
vi.mock( '../../hooks/use-agent-layout-manager', () => ( {
	default: () => ( {
		isDocked: false,
		closeSidebar: vi.fn(),
		openSidebar: vi.fn(),
		createAgentPortal: ( children: React.ReactNode ) => children,
	} ),
} ) );
vi.mock( '../editor-ai-chat-button', () => ( {
	__esModule: true,
	default: ( { onOpenChat, onClose }: { onOpenChat: () => void; onClose: () => void } ) => (
		<>
			<button type="button" onClick={ onOpenChat }>
				Open the agent
			</button>
			<button type="button" onClick={ onClose }>
				Close the agent
			</button>
		</>
	),
} ) );
vi.mock( '../agent-dock/style.scss', () => ( {} ) );
vi.mock( '../teaser-dock/style.scss', () => ( {} ) );

function setInlineData( value: unknown ) {
	( window as { agentsManagerData?: unknown } ).agentsManagerData = value;
}

const mockApiFetch = vi.mocked( apiFetch );

function renderTeaserDock() {
	return render(
		<MemoryRouter>
			<TeaserDock teaser={ TEASER } />
		</MemoryRouter>
	);
}

async function openAndCloseTheAgent() {
	fireEvent.click( screen.getByRole( 'button', { name: 'Open the agent' } ) );
	fireEvent.click( screen.getByRole( 'button', { name: 'Close the agent' } ) );
	// The store saves from a fire-and-forget request.
	await act( async () => {} );
}

describe( 'TeaserDock', () => {
	beforeEach( () => {
		// The store outlives each test.
		( dispatch( AGENTS_MANAGER_STORE ) as AgentsManagerDispatch ).setIsOpen( false, false );
	} );

	afterEach( () => {
		setInlineData( undefined );
		document.getElementById( ADMIN_BAR_AI_CHAT_BUTTON_ID )?.remove();
	} );

	it( 'starts closed and records one view when opened', async () => {
		setInlineData( { teaser: TEASER } );
		renderTeaserDock();

		expect(
			screen.queryByRole( 'heading', { name: 'Meet the WordPress Agent' } )
		).not.toBeInTheDocument();
		expect( recordAgentsManagerTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_agents_manager_teaser_view',
			expect.anything()
		);

		fireEvent.click( screen.getByRole( 'button', { name: 'Open the agent' } ) );

		expect( screen.getByRole( 'heading', { name: 'Meet the WordPress Agent' } ) ).toBeVisible();
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledTimes( 1 );
		expect( recordAgentsManagerTracksEvent ).toHaveBeenCalledWith(
			'calypso_agents_manager_teaser_view',
			{ section: 'gutenberg-teaser', variation: 'wp_agent_promotion' }
		);
	} );

	it( 'does not save its open state on a teaser host', async () => {
		setInlineData( { teaser: TEASER } );
		renderTeaserDock();

		await openAndCloseTheAgent();

		expect( mockApiFetch ).not.toHaveBeenCalled();
	} );

	it( 'saves the same open state on a host that is not a teaser', async () => {
		renderTeaserDock();

		await openAndCloseTheAgent();

		expect( mockApiFetch ).toHaveBeenCalledWith(
			expect.objectContaining( { method: 'PUT', data: { agents_manager_open: false } } )
		);
	} );

	it( 'reveals the top-bar button that the host added hidden', () => {
		const button = document.createElement( 'li' );
		button.id = ADMIN_BAR_AI_CHAT_BUTTON_ID;
		button.classList.add( TEASER_PENDING_CLASS, 'other-class' );
		document.body.appendChild( button );

		renderTeaserDock();

		expect( button ).not.toHaveClass( TEASER_PENDING_CLASS );
		expect( button ).toHaveClass( 'other-class' );
	} );

	it.each( [
		[
			'the close button',
			() => {
				const closeButton = screen.getByRole( 'button', { name: 'Close' } );
				closeButton.focus();
				fireEvent.click( closeButton );
			},
		],
		[
			'Escape',
			() => {
				screen.getByRole( 'link', { name: 'Upgrade to use the WordPress Agent' } ).focus();
				fireEvent.keyDown( document, { key: 'Escape' } );
			},
		],
	] )( 'returns focus to the button that opened it when closed with %s', ( _case, close ) => {
		setInlineData( { teaser: TEASER } );
		renderTeaserDock();
		const openButton = screen.getByRole( 'button', { name: 'Open the agent' } );
		openButton.focus();
		fireEvent.click( openButton );

		close();

		expect(
			screen.queryByRole( 'heading', { name: 'Meet the WordPress Agent' } )
		).not.toBeInTheDocument();
		expect( openButton ).toHaveFocus();
	} );
} );

describe( 'AgentTeaser', () => {
	it.each( [
		[ 'nothing until the store has loaded', false, 0 ],
		[ 'the entry button once it has', true, 1 ],
	] )( 'renders %s', ( _case, hasLoaded, buttons ) => {
		vi.mocked( useAiChatEntryState ).mockReturnValue( { hasLoaded, isChatVisible: false } );

		render( <AgentTeaser sectionName="gutenberg-teaser" teaser={ TEASER } /> );

		expect( screen.queryAllByRole( 'button', { name: 'Open the agent' } ) ).toHaveLength( buttons );
	} );
} );
