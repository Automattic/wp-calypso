/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import WordPressMcpDevToolSection from '../wordpress-mcp-section';

const API = 'https://public-api.wordpress.com';

describe( '<WordPressMcpDevToolSection>', () => {
	afterEach( () => nock.cleanAll() );

	test( 'shows the card, links to the MCP settings, and records one view and each click with the agency ID', async () => {
		const recordTracksEvent = vi.fn();
		nock( API )
			.get( '/wpcom/v2/agency' )
			.reply( 200, [ { id: 42 } ] );

		render( <WordPressMcpDevToolSection recordTracksEvent={ recordTracksEvent } /> );

		expect( screen.getByRole( 'heading', { name: 'WordPress MCP' } ) ).toBeVisible();
		expect( screen.getByText( 'Build & Manage' ) ).toBeVisible();
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 5 );

		const link = screen.getByRole( 'link', { name: /Connect your AI agent/ } );
		expect( link ).toHaveAttribute(
			'href',
			'https://my.wordpress.com/me/preferences/mcp?utm_source=a4a-dev-tools'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );

		await waitFor( () =>
			expect( recordTracksEvent ).toHaveBeenCalledWith(
				'calypso_a4a_dev_tools_wordpress_mcp_view',
				{ agency_id: 42 }
			)
		);

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		await userEvent.click( link );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_dev_tools_wordpress_mcp_click', {
			agency_id: 42,
		} );
		expect(
			recordTracksEvent.mock.calls.filter(
				( [ name ] ) => name === 'calypso_a4a_dev_tools_wordpress_mcp_view'
			)
		).toHaveLength( 1 );
	} );

	test( 'the illustration has one alt text and nothing focusable, including "Send to client"', async () => {
		nock( API )
			.get( '/wpcom/v2/agency' )
			.reply( 200, [ { id: 42 } ] );

		render( <WordPressMcpDevToolSection recordTracksEvent={ vi.fn() } /> );

		const illustration = screen.getByRole( 'img' );
		expect( illustration ).toHaveAccessibleName( /AI agent chat updating plugins/ );
		expect( illustration.querySelectorAll( 'a, button, [tabindex]' ) ).toHaveLength( 0 );
		expect( screen.queryByRole( 'button', { name: 'Send to client' } ) ).not.toBeInTheDocument();
	} );
} );
