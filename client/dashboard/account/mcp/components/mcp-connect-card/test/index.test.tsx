/** @vitest-environment jsdom */
import { isAutomatticianQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { useState } from 'react';
import { type Mock, vi } from 'vitest';
import McpConnectCard from '..';
import { render, queryClient } from '../../../../../test-utils';
import { MCP_SERVER_NAME, MCP_SERVER_URL, HELPER_PROMPT } from '../../../utils/connect-agents';

let writeText: Mock;
let connections: string[];

beforeEach( () => {
	queryClient.setQueryData( isAutomatticianQuery().queryKey, false );
	connections = [];
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/me/mcp-connections' )
		.query( true )
		.reply( 200, () => ( { connections, access_level: null, other_connections: 0 } ) );
	writeText = vi.fn().mockResolvedValue( undefined );
	Object.defineProperty( navigator, 'clipboard', { value: { writeText }, configurable: true } );
} );

function renderCard( props: Partial< Parameters< typeof McpConnectCard >[ 0 ] > = {} ) {
	return render(
		<McpConnectCard mcpEnabled onTurnOn={ vi.fn() } isTurningOn={ false } { ...props } />,
		{ queryClient }
	);
}

describe( '<McpConnectCard />', () => {
	test( 'links the chat apps to their WordPress.com listings in a new tab', () => {
		renderCard();

		const claude = screen.getByRole( 'link', { name: 'Claude' } );
		expect( claude ).toHaveAttribute( 'href', 'https://wp.me/claude' );
		expect( claude ).toHaveAttribute( 'target', '_blank' );
		expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toHaveAttribute(
			'href',
			'https://wp.me/chatgpt'
		);
	} );

	test( 'tells screen readers that a link tile opens a new tab', () => {
		renderCard();

		expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toHaveAccessibleDescription(
			'OpenAI’s chat app Add plugin (opens in a new tab)'
		);
	} );

	test( 'marks the tile of a connected agent, and no other', async () => {
		connections = [ 'chatgpt' ];
		renderCard();

		await waitFor( () =>
			expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toHaveAccessibleDescription(
				'Connected OpenAI’s chat app View plugin (opens in a new tab)'
			)
		);
		expect( screen.getAllByText( 'Connected' ) ).toHaveLength( 1 );
	} );

	test( 'links Cursor to the WordPress.com plugin on its Marketplace', () => {
		renderCard();

		expect( screen.getByRole( 'link', { name: 'Cursor' } ) ).toHaveAttribute(
			'href',
			'https://cursor.com/marketplace/wordpress/wordpress-com'
		);
	} );

	test( 'names each tile by its agent and describes it by the rest', () => {
		renderCard();

		expect( screen.getByRole( 'button', { name: 'Claude Code' } ) ).toHaveAccessibleDescription(
			'Anthropic’s coding agent Copy command'
		);
	} );

	test( 'keeps block elements out of the tile buttons and inline text', () => {
		renderCard();

		const blocks = document.querySelectorAll(
			'.mcp-connect__tile-target *, .mcp-connect__text div, .mcp-connect__action div'
		);
		expect( blocks ).toHaveLength( 0 );
	} );

	test( 'opens VS Code’s install page with the server config', () => {
		renderCard();

		const url = new URL( screen.getByRole( 'link', { name: 'VS Code' } ).getAttribute( 'href' )! );
		const target = url.searchParams.get( 'url' )!;
		const prefix = 'vscode:mcp/install?';

		expect( url.origin + url.pathname ).toBe( 'https://vscode.dev/redirect' );
		expect( target.startsWith( prefix ) ).toBe( true );
		expect( JSON.parse( decodeURIComponent( target.slice( prefix.length ) ) ) ).toEqual( {
			name: MCP_SERVER_NAME,
			type: 'http',
			url: MCP_SERVER_URL,
		} );
	} );

	test( 'records the open when a link tile is clicked', async () => {
		const { recordTracksEvent } = renderCard();

		await userEvent.click( screen.getByRole( 'link', { name: 'Cursor' } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_mcp_connect_click',
			expect.objectContaining( { agent: 'cursor', action: 'open' } )
		);
	} );

	test( 'copies the Claude Code command and confirms it', async () => {
		const { recordTracksEvent } = renderCard();

		const tile = screen.getByRole( 'button', { name: 'Claude Code' } );
		await userEvent.click( tile );

		expect( writeText ).toHaveBeenCalledWith(
			`claude mcp add --transport http ${ MCP_SERVER_NAME } ${ MCP_SERVER_URL }`
		);
		await waitFor( () => expect( tile ).toHaveAccessibleDescription( /Copied$/ ) );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_dashboard_mcp_connect_click',
			expect.objectContaining( { agent: 'claude-code', action: 'copy' } )
		);
	} );

	test( 'records nothing when the copy fails', async () => {
		writeText.mockRejectedValue( new Error( 'Blocked' ) );
		const { recordTracksEvent } = renderCard();

		const tile = screen.getByRole( 'button', { name: 'Claude Code' } );
		await userEvent.click( tile );

		expect( writeText ).toHaveBeenCalled();
		expect( tile ).toHaveAccessibleDescription( /Copy command$/ );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_dashboard_mcp_connect_click',
			expect.anything()
		);
	} );

	test( 'shows the text, selected, when the copy fails', async () => {
		writeText.mockRejectedValueOnce( new Error( 'Blocked' ) );
		renderCard();

		await userEvent.click( screen.getByRole( 'button', { name: 'Claude Code' } ) );

		const field = await screen.findByRole( 'textbox', { name: 'Your browser blocked copying' } );
		expect( field ).toHaveAccessibleDescription( 'Press Ctrl+C or ⌘C to copy this text.' );
		expect( field ).toHaveValue(
			`claude mcp add --transport http ${ MCP_SERVER_NAME } ${ MCP_SERVER_URL }`
		);
		expect( field ).toHaveFocus();
		expect( ( field as HTMLTextAreaElement ).selectionEnd ).toBe(
			( field as HTMLTextAreaElement ).value.length
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Copy prompt' } ) );

		await waitFor( () => expect( field ).not.toBeInTheDocument() );
	} );

	test( 'selects the text again when the same copy fails twice', async () => {
		writeText.mockRejectedValue( new Error( 'Blocked' ) );
		renderCard();

		const tile = screen.getByRole( 'button', { name: 'Claude Code' } );
		await userEvent.click( tile );
		const field = await screen.findByRole( 'textbox', { name: 'Your browser blocked copying' } );
		await userEvent.click( tile );

		await waitFor( () => expect( field ).toHaveFocus() );
		expect( ( field as HTMLTextAreaElement ).selectionStart ).toBe( 0 );
		expect( ( field as HTMLTextAreaElement ).selectionEnd ).toBe(
			( field as HTMLTextAreaElement ).value.length
		);
	} );

	test( 'copies the prompt that lets an agent connect itself', async () => {
		const { recordTracksEvent } = renderCard();

		await userEvent.click( screen.getByRole( 'button', { name: 'Copy prompt' } ) );

		expect( writeText ).toHaveBeenCalledWith( HELPER_PROMPT );
		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_dashboard_mcp_connect_helper_copy',
				expect.any( Object )
			)
		);
	} );

	test( 'gives Antigravity the same prompt', async () => {
		renderCard();

		await userEvent.click( screen.getByRole( 'button', { name: 'Antigravity' } ) );

		expect( writeText ).toHaveBeenCalledWith( HELPER_PROMPT );
	} );

	test( 'links Manual setup to the setup page while access is on', () => {
		renderCard();

		expect( screen.getByRole( 'link', { name: 'Manual setup' } ) ).toHaveAttribute(
			'href',
			'/me/agents/connect/setup'
		);
	} );

	test( 'offers to turn MCP access on while it is off', async () => {
		const onTurnOn = vi.fn();
		renderCard( { mcpEnabled: false, onTurnOn } );

		await userEvent.click( screen.getByRole( 'button', { name: 'Turn on MCP access' } ) );

		expect( onTurnOn ).toHaveBeenCalled();
		expect( screen.queryByRole( 'link', { name: 'Manual setup' } ) ).not.toBeInTheDocument();
	} );

	test( 'says access is read-only, with no button, when sites were added', () => {
		renderCard( { mcpEnabled: false, addedSiteCount: 6 } );

		expect( screen.getByText( 'MCP access is read-only on 6 sites' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'MCP access is off' ) ).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Turn on MCP access' } )
		).not.toBeInTheDocument();
	} );

	test( 'moves focus to the first tile after turning access on', async () => {
		function Harness() {
			const [ enabled, setEnabled ] = useState( false );
			return (
				<McpConnectCard
					mcpEnabled={ enabled }
					onTurnOn={ () => setEnabled( true ) }
					isTurningOn={ false }
				/>
			);
		}
		render( <Harness />, { queryClient } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Turn on MCP access' } ) );

		await waitFor( () => expect( screen.getByRole( 'link', { name: 'ChatGPT' } ) ).toHaveFocus() );
	} );

	test( 'leaves focus alone when access is turned on with the toggle', async () => {
		function Harness() {
			const [ enabled, setEnabled ] = useState( false );
			return (
				<>
					<McpConnectCard mcpEnabled={ enabled } onTurnOn={ vi.fn() } isTurningOn={ false } />
					<button
						type="button"
						onClick={ ( event ) => {
							// The real toggle disables while saving, which drops focus to the body.
							event.currentTarget.blur();
							setEnabled( true );
						} }
					>
						Toggle
					</button>
				</>
			);
		}
		render( <Harness />, { queryClient } );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Toggle' } ) );

		await screen.findByRole( 'link', { name: 'Manual setup' } );
		expect( document.body ).toHaveFocus();
	} );

	test( 'on a site, links Manual setup to the site setup page and describes what connected tools can do', () => {
		renderCard( { siteSlug: 'example.wordpress.com' } );

		expect( screen.getByRole( 'link', { name: 'Manual setup' } ) ).toHaveAttribute(
			'href',
			'/sites/example.wordpress.com/settings/ai-tools/setup'
		);
		expect(
			screen.getByText(
				'Connect ChatGPT, Claude, or another AI tool with our MCP, then ask it to edit, design, and handle everyday site tasks.'
			)
		).toBeVisible();
	} );

	test( 'on a site, offers to turn MCP access on for that site', async () => {
		const onTurnOn = vi.fn();
		renderCard( { siteSlug: 'example.wordpress.com', mcpEnabled: false, onTurnOn } );

		expect( screen.getByText( 'MCP access is off for this site' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Turn on MCP access' } ) );

		expect( onTurnOn ).toHaveBeenCalled();
	} );

	test( 'hides the MCP-off notice while access is on', () => {
		renderCard();

		expect( screen.queryByText( 'MCP access is off' ) ).not.toBeInTheDocument();
	} );
} );
