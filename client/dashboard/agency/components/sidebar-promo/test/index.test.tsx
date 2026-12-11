/**
 * @vitest-environment jsdom
 */

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, vi, test } from 'vitest';
import SidebarPromo, { isSitesPath } from '../index';
import { WORDPRESS_MCP_SETUP_URL } from '../wordpress-mcp';

vi.mock( '@automattic/calypso-config', () => ( {
	default: () => undefined,
	isEnabled: () => true,
} ) );

// Reports every observed element as on screen, so the view is recorded.
beforeEach( () => {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			constructor( private cb: ( entries: Partial< IntersectionObserverEntry >[] ) => void ) {}
			observe() {
				this.cb( [ { isIntersecting: true } ] );
			}
			disconnect() {}
		}
	);
} );

describe( 'isSitesPath', () => {
	test.each( [ '/sites', '/sites/', '/sites/example.com', '/sites/example.com/settings' ] )(
		'matches %s',
		( path ) => expect( isSitesPath( path ) ).toBe( true )
	);

	test.each( [ '/', '/sitesfoo', '/marketplace/sites', '/dev-tools', '', null, undefined ] )(
		'does not match %s',
		( path ) => expect( isSitesPath( path ) ).toBe( false )
	);
} );

describe( '<SidebarPromo>', () => {
	test( 'shows WordPress MCP on the Sites pages', () => {
		const recordTracksEvent = vi.fn();
		render(
			<SidebarPromo pathname="/sites/example.com" recordTracksEvent={ recordTracksEvent } />
		);

		// The view is recorded once per page load.
		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_wordpress_mcp_promo_view', {
			placement: 'sidebar',
		} );
		expect( screen.getByText( 'WordPress MCP' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Free' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'Spacefast' ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'link', { name: /Set up now/ } ) ).toHaveAttribute(
			'href',
			WORDPRESS_MCP_SETUP_URL
		);
	} );

	test( 'keeps Spacefast everywhere else', () => {
		render( <SidebarPromo pathname="/purchases" recordTracksEvent={ vi.fn() } /> );

		expect( screen.getByText( 'Spacefast' ) ).toBeInTheDocument();
		expect( screen.queryByText( 'WordPress MCP' ) ).not.toBeInTheDocument();
	} );

	test( 'records a click', () => {
		const recordTracksEvent = vi.fn();
		render( <SidebarPromo pathname="/sites" recordTracksEvent={ recordTracksEvent } /> );

		fireEvent.click( screen.getByRole( 'link', { name: /Set up now/ } ) );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_a4a_wordpress_mcp_promo_click', {
			placement: 'sidebar',
		} );
	} );
} );
