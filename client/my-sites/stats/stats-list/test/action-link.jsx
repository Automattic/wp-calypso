/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import StatsActionLink from '../action-link';

vi.mock( 'calypso/lib/analytics/ga', () => ( { gaRecordEvent: vi.fn() } ) );

describe( 'StatsActionLink', () => {
	it( 'links to an http(s) URL', () => {
		render( <StatsActionLink href="https://example.com/" moduleName="Referrers" /> );

		const link = screen.getByRole( 'link', { name: 'View content in a new window' } );
		expect( link ).toBeVisible();
		expect( link ).toHaveAttribute( 'href', 'https://example.com/' );
	} );

	it( 'renders no link for a URL with another scheme', () => {
		render( <StatsActionLink href="data:text/html,x" moduleName="Referrers" /> );

		expect( screen.queryByRole( 'link' ) ).not.toBeInTheDocument();
	} );
} );
