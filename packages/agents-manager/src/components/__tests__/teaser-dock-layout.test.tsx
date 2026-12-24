import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { TeaserDock } from '../teaser-dock/teaser-dock';
import type { AgentTeaserData } from '../teaser-dock/types';

const TEASER: AgentTeaserData = { upgradeUrl: 'https://wordpress.com/setup/plan-upgrade?x=1' };
const SIDEBAR_OPEN_CLASS = 'agents-manager-sidebar-container--sidebar-open';
const SITE_EDITOR_BODY_CLASSES = [ 'wp-admin', 'site-editor-php', 'is-fullscreen-mode' ];

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn( () => Promise.resolve( {} ) ) } ) );
vi.mock( '../../contexts', () => ( {
	useAgentsManagerContext: () => ( { sectionName: 'gutenberg-teaser', resumeChat: () => {} } ),
} ) );
vi.mock( '../../utils/tracks', () => ( {
	recordBigSkyTracksEvent: vi.fn(),
	recordAgentsManagerTracksEvent: vi.fn(),
} ) );
vi.mock( '../editor-ai-chat-button', () => ( {
	__esModule: true,
	default: ( { onOpenChat }: { onOpenChat: () => void } ) => (
		<button type="button" onClick={ onOpenChat }>
			Open the agent
		</button>
	),
} ) );
vi.mock( '../agent-dock/style.scss', () => ( {} ) );
vi.mock( '../teaser-dock/style.scss', () => ( {} ) );

// Unlike `teaser-dock.test.tsx`, this suite runs the real layout manager, which owns the
// docked sidebar's body classes.
describe( 'TeaserDock in the Site Editor', () => {
	beforeEach( () => {
		// A wide screen, where the layout manager docks.
		vi.spyOn( window, 'matchMedia' ).mockImplementation(
			( query: string ) =>
				( {
					matches: true,
					media: query,
					onchange: null,
					addListener: vi.fn(),
					removeListener: vi.fn(),
					addEventListener: vi.fn(),
					removeEventListener: vi.fn(),
					dispatchEvent: vi.fn(),
				} ) as MediaQueryList
		);
		document.body.classList.add( ...SITE_EDITOR_BODY_CLASSES );
		window.history.replaceState( {}, '', '/wp-admin/site-editor.php?canvas=edit' );
		( window as { agentsManagerData?: unknown } ).agentsManagerData = { teaser: TEASER };
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		document.body.classList.remove( ...SITE_EDITOR_BODY_CLASSES );
		window.history.replaceState( {}, '', '/' );
		( window as { agentsManagerData?: unknown } ).agentsManagerData = undefined;
	} );

	it( 'keeps the open sidebar closable after going back to the navigation view', async () => {
		render( <TeaserDock teaser={ TEASER } /> );
		fireEvent.click( screen.getByRole( 'button', { name: 'Open the agent' } ) );
		await act( async () => {} );

		// The Site Editor leaves the canvas with `pushState`, which takes the editor toolbar away.
		act( () => window.history.pushState( {}, '', '/wp-admin/site-editor.php' ) );
		await act( async () => {} );

		// The portal stays `display: none` until the package stylesheet, mocked here, reveals it.
		expect( document.body ).toHaveClass( SIDEBAR_OPEN_CLASS );
		expect(
			screen.getByRole( 'heading', { name: 'Meet the WordPress Agent', hidden: true } )
		).toBeInTheDocument();

		fireEvent.click( screen.getByRole( 'button', { name: 'Close', hidden: true } ) );

		expect( document.body ).not.toHaveClass( SIDEBAR_OPEN_CLASS );
	} );
} );
