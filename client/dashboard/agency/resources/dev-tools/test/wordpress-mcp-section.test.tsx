/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import WordPressMcpDevToolSection from '../wordpress-mcp-section';

describe( '<WordPressMcpDevToolSection>', () => {
	test( 'shows the card, links to the MCP settings, and records one view and each click', async () => {
		const recordTracksEvent = vi.fn();

		render( <WordPressMcpDevToolSection recordTracksEvent={ recordTracksEvent } /> );

		expect( screen.getByRole( 'heading', { name: 'WordPress MCP' } ) ).toBeVisible();
		expect( screen.getByText( 'Build & Manage' ) ).toBeVisible();
		expect( screen.getAllByRole( 'listitem' ) ).toHaveLength( 5 );

		const link = screen.getByRole( 'link', { name: /Connect your AI agent/ } );
		expect( link ).toHaveAttribute(
			'href',
			'https://my.wordpress.com/me/ai-agents/permissions?utm_source=a4a-dev-tools'
		);
		expect( link ).toHaveAttribute( 'target', '_blank' );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_dev_tools_wordpress_mcp_view' );

		link.addEventListener( 'click', ( event ) => event.preventDefault() );
		await userEvent.click( link );
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_dev_tools_wordpress_mcp_click' );
		expect(
			recordTracksEvent.mock.calls.filter(
				( [ name ] ) => name === 'calypso_a4a_dev_tools_wordpress_mcp_view'
			)
		).toHaveLength( 1 );
	} );

	test( 'the illustration has one alt text and nothing focusable, including "Send to client"', () => {
		render( <WordPressMcpDevToolSection recordTracksEvent={ vi.fn() } /> );

		const illustration = screen.getByRole( 'img' );
		expect( illustration ).toHaveAccessibleName( /AI agent chat updating plugins/ );
		expect( illustration.querySelectorAll( 'a, button, [tabindex]' ) ).toHaveLength( 0 );
		expect( screen.queryByRole( 'button', { name: 'Send to client' } ) ).not.toBeInTheDocument();
	} );
} );
