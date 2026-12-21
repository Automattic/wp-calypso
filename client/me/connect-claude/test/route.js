/**
 * @vitest-environment jsdom
 */
import page from '@automattic/calypso-router';
import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import meSection from 'calypso/me';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';

const flags = vi.hoisted( () => new Set() );

vi.mock( '@automattic/calypso-config', async ( importOriginal ) => {
	const actual = await importOriginal();
	const isEnabled = ( flag ) => flags.has( flag );
	const config = Object.assign( ( key ) => actual.default( key ), actual.default, { isEnabled } );
	return { ...actual, default: config, isEnabled };
} );
vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/controller/preferences', () => ( {
	setupPreferences: ( context, next ) => next(),
} ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );

const handlersFor = ( path ) =>
	vi
		.mocked( page )
		.mock.calls.find( ( [ registered ] ) => registered === path )
		?.slice( 1 );

describe( 'me section routes', () => {
	beforeEach( () => {
		flags.clear();
		vi.mocked( page ).mockClear();
	} );

	test( 'registers /me/connect-claude when sign-in-with-claude is on', () => {
		flags.add( 'sign-in-with-claude' );
		meSection();

		const context = {};
		for ( const handler of handlersFor( '/me/connect-claude' ) ?? [] ) {
			handler( context, () => {} );
			if ( context.primary ) {
				break;
			}
		}
		renderWithProvider( context.primary ?? null );

		expect( screen.getByRole( 'link', { name: 'Connect to Claude' } ) ).toBeVisible();
	} );

	test( 'does not register /me/connect-claude when sign-in-with-claude is off', () => {
		meSection();

		expect( handlersFor( '/me' ) ).toBeDefined();
		expect( handlersFor( '/me/connect-claude' ) ).toBeUndefined();
	} );
} );
