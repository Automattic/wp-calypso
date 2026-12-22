/**
 * @vitest-environment jsdom
 */
import '@testing-library/jest-dom';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render, renderLoaded } from '../../../../../test-utils';
import AiToolView from '../ai-tool-view';
import type { McpConnections } from '@automattic/api-core';

// While a wait polls, a check can come before the test's own, so a mock it needs then persists.
function mockConnections( reply: Partial< McpConnections > = {}, { persist = false } = {} ) {
	return nock( 'https://public-api.wordpress.com' )
		.persist( persist )
		.get( '/wpcom/v2/me/mcp-connections' )
		.reply( 200, { connections: [], access_level: null, other_connections: 0, ...reply } );
}

// The chat a connected tool's Open link starts: its new-chat page, and the first message it sends, if any.
function chatLink( link: HTMLElement ) {
	const url = new URL( link.getAttribute( 'href' ) ?? '' );
	return { page: url.origin + url.pathname, prompt: url.searchParams.get( 'q' ) };
}

const STARTER_PROMPT =
	'Build me a new website with WordPress.com. Ask me a few questions about it before you start.';

// What the user does on coming back from the AI tool's tab.
async function returnToTab() {
	await act( async () => {
		window.dispatchEvent( new Event( 'focus' ) );
	} );
}

// The test environment isn't production, so its events are test ones.
const AUDIENCE_PROPS = { is_a11n: 'false', is_test: 'true' };

// The current user's teams, as the mocked request returns them.
let teams: { slug: string }[] = [];

const INTRO =
	'Connect your AI tool to WordPress.com and allow full access. Then build your site by chatting.';

describe( '<AiToolView>', () => {
	beforeEach( () => {
		teams = [];
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/read/teams' )
			.reply( 200, () => ( { number: teams.length, teams } ) );
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'offers to connect ChatGPT, Claude or another AI tool', async () => {
		const scope = mockConnections();
		render( <AiToolView onBack={ vi.fn() } /> );

		expect( screen.getByText( INTRO ) ).toHaveFocus();
		expect(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'ChatGPT' } )
		).toHaveAttribute( 'href', 'https://wp.me/chatgpt' );
		expect(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'Claude' } )
		).toHaveAttribute( 'href', 'https://wp.me/claude' );
		expect( screen.getByRole( 'button', { name: 'Copy prompt' } ) ).toBeVisible();
		await vi.waitFor( () => expect( scope.isDone() ).toBe( true ) );
	} );

	test( 'shows a tool connected before the step opened', async () => {
		mockConnections( { connections: [ 'chatgpt' ], access_level: 'full' } );
		const { recordTracksEvent } = render( <AiToolView onBack={ vi.fn() } /> );

		expect(
			await screen.findByText( 'Already connected to your WordPress.com account' )
		).toBeVisible();
		expect( screen.getByText( INTRO ) ).toBeVisible();
		expect(
			chatLink( screen.getByRole( 'link', { name: 'Open ChatGPT (opens in a new tab)' } ) )
		).toEqual( {
			page: 'https://chatgpt.com/',
			prompt: STARTER_PROMPT,
		} );
		await vi.waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_sites_new_site_ai_tool_connected',
				{
					...AUDIENCE_PROPS,
					integration: 'chatgpt',
					already_connected: true,
					after_connect_click: false,
					read_only: false,
				}
			)
		);
	} );

	test( 'waits for a tool after Connect and shows it once it connects', async () => {
		const user = userEvent.setup();
		const firstCheck = mockConnections();
		const { recordTracksEvent } = render( <AiToolView onBack={ vi.fn() } /> );
		await vi.waitFor( () => expect( firstCheck.isDone() ).toBe( true ) );

		await user.click(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'Claude' } )
		);

		expect(
			screen.getByText( 'Finish in the new tab. This updates once you’re connected.' )
		).toBeVisible();
		expect( screen.getByText( 'Waiting' ) ).toBeVisible();
		// Waiting replaced the focused Connect link, so focus stays in the step rather than falling to the page.
		expect( screen.getByText( INTRO ) ).toHaveFocus();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_ai_tool_connect_click',
			{ ...AUDIENCE_PROPS, integration: 'claude', try_again: false }
		);

		mockConnections( { connections: [ 'claude' ], access_level: 'full' }, { persist: true } );
		await returnToTab();

		expect( await screen.findByText( 'Connected to your WordPress.com account' ) ).toBeVisible();
		// Claude warns about a prompt from a link, so it opens an empty chat.
		expect(
			chatLink( screen.getByRole( 'link', { name: 'Open Claude (opens in a new tab)' } ) )
		).toEqual( {
			page: 'https://claude.ai/new',
			prompt: null,
		} );
		await vi.waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_sites_new_site_ai_tool_connected',
				{
					...AUDIENCE_PROPS,
					integration: 'claude',
					already_connected: false,
					after_connect_click: true,
					read_only: false,
				}
			)
		);
	} );

	test( 'records a tool that connects without its Connect click', async () => {
		const firstCheck = mockConnections();
		const { recordTracksEvent } = render( <AiToolView onBack={ vi.fn() } /> );
		await vi.waitFor( () => expect( firstCheck.isDone() ).toBe( true ) );

		mockConnections( { connections: [ 'claude' ], access_level: 'full' } );
		await returnToTab();

		expect( await screen.findByText( 'Connected to your WordPress.com account' ) ).toBeVisible();
		await vi.waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_sites_new_site_ai_tool_connected',
				{
					...AUDIENCE_PROPS,
					integration: 'claude',
					already_connected: false,
					after_connect_click: false,
					read_only: false,
				}
			)
		);
	} );

	test( 'offers Try again for a tool still not connected 30 seconds after Connect', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		const startedAt = Date.UTC( 2026, 11, 10, 12 );
		vi.setSystemTime( startedAt );
		const user = userEvent.setup();
		const firstCheck = mockConnections();
		render( <AiToolView onBack={ vi.fn() } /> );
		await vi.waitFor( () => expect( firstCheck.isDone() ).toBe( true ) );

		await user.click(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'ChatGPT' } )
		);
		vi.setSystemTime( startedAt + 31 * 1000 );
		mockConnections( {}, { persist: true } );
		await returnToTab();

		expect( await screen.findByText( 'Not connected yet' ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', { name: 'Try again (opens in a new tab)', description: 'ChatGPT' } )
		).toHaveAttribute( 'href', 'https://wp.me/chatgpt' );
	} );

	test( 'ignores a check sent before the user came back', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		const startedAt = Date.UTC( 2026, 11, 10, 12 );
		vi.setSystemTime( startedAt );
		const user = userEvent.setup();
		const firstCheck = mockConnections();
		render( <AiToolView onBack={ vi.fn() } /> );
		await vi.waitFor( () => expect( firstCheck.isDone() ).toBe( true ) );

		await user.click(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'Claude' } )
		);
		let answerStaleCheck = () => {};
		const staleCheck = nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/me/mcp-connections' )
			.reply(
				() =>
					new Promise( ( resolve ) => {
						answerStaleCheck = () =>
							resolve( [ 200, { connections: [], access_level: null, other_connections: 0 } ] );
					} )
			);
		await returnToTab();
		await vi.waitFor( () => expect( staleCheck.isDone() ).toBe( true ) );

		await act( async () => {
			window.dispatchEvent( new Event( 'blur' ) );
		} );
		vi.setSystemTime( startedAt + 31 * 1000 );
		mockConnections( { connections: [ 'claude' ], access_level: 'full' }, { persist: true } );
		await returnToTab();
		await act( async () => answerStaleCheck() );

		expect( await screen.findByText( 'Connected to your WordPress.com account' ) ).toBeVisible();
		expect( screen.queryByText( 'Not connected yet' ) ).not.toBeInTheDocument();
	} );

	test( 'asks for full access when the account is read only', async () => {
		mockConnections( { connections: [ 'chatgpt' ], access_level: 'read_only' } );
		const { recordTracksEvent } = render( <AiToolView onBack={ vi.fn() } /> );

		expect( await screen.findByText( 'Can view your sites, but not change them' ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', {
				name: 'Allow full access (opens in a new tab)',
				description: 'ChatGPT',
			} )
		).toHaveAttribute( 'href', expect.stringContaining( '/me/preferences/mcp/write' ) );
		expect(
			screen.queryByRole( 'link', { name: 'Open ChatGPT (opens in a new tab)' } )
		).not.toBeInTheDocument();
		await vi.waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_sites_new_site_ai_tool_read_only_view',
				{ ...AUDIENCE_PROPS, integration: 'chatgpt' }
			)
		);

		mockConnections( { connections: [ 'chatgpt' ], access_level: 'full' } );
		await returnToTab();

		expect(
			await screen.findByRole( 'link', { name: 'Open ChatGPT (opens in a new tab)' } )
		).toBeVisible();
	} );

	test( 'copies the prompt and notices another AI tool connecting', async () => {
		const user = userEvent.setup();
		const firstCheck = mockConnections( { other_connections: 1 } );
		const { recordTracksEvent } = render( <AiToolView onBack={ vi.fn() } /> );
		await vi.waitFor( () => expect( firstCheck.isDone() ).toBe( true ) );

		await user.click( screen.getByRole( 'button', { name: 'Copy prompt' } ) );

		expect( await navigator.clipboard.readText() ).toContain(
			'https://public-api.wordpress.com/wpcom/v2/mcp/v1'
		);
		expect( screen.getByRole( 'button', { name: 'Copied' } ) ).toBeVisible();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_ai_tool_prompt_copy',
			AUDIENCE_PROPS
		);

		mockConnections( { other_connections: 2 }, { persist: true } );
		await returnToTab();

		expect( await screen.findByText( 'Connected' ) ).toBeVisible();
		expect( screen.queryByRole( 'button', { name: 'Copy prompt' } ) ).not.toBeInTheDocument();
		await vi.waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_sites_new_site_ai_tool_connected',
				{
					...AUDIENCE_PROPS,
					integration: 'other',
					already_connected: false,
					after_connect_click: true,
					read_only: false,
				}
			)
		);
	} );

	test( 'flags a click from an Automattician', async () => {
		const user = userEvent.setup();
		teams = [ { slug: 'a8c' } ];
		mockConnections();
		const { recordTracksEvent } = await renderLoaded( <AiToolView onBack={ vi.fn() } /> );

		await user.click(
			screen.getByRole( 'link', { name: 'Connect (opens in a new tab)', description: 'Claude' } )
		);

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_sites_new_site_ai_tool_connect_click',
			{ is_a11n: 'true', is_test: 'true', integration: 'claude', try_again: false }
		);
	} );

	test( 'goes back', async () => {
		const user = userEvent.setup();
		const onBack = vi.fn();
		const scope = mockConnections();
		render( <AiToolView onBack={ onBack } /> );
		await vi.waitFor( () => expect( scope.isDone() ).toBe( true ) );

		await user.click( screen.getByRole( 'button', { name: 'Back' } ) );

		expect( onBack ).toHaveBeenCalled();
	} );
} );
