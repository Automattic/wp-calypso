/**
 * @vitest-environment jsdom
 */

import { dispatch, resolveSelect } from '@wordpress/data';
import { vi } from 'vitest';
import { register } from '../index';

const mockWpcomRequest = vi.fn();

vi.mock( '../../wpcom-request', () => ( {
	__esModule: true,
	default: ( params: unknown ) => mockWpcomRequest( params ),
	canAccessWpcomApis: () => true,
} ) );

vi.mock( 'wpcom-proxy-request', async () => ( {
	...( await vi.importActual< typeof import( 'wpcom-proxy-request' ) >( 'wpcom-proxy-request' ) ),
	isCookieAuthMissing: () => false,
} ) );

const storeKey = register();

const storeResolveSelect = resolveSelect( storeKey ) as unknown as {
	getIsMinimized: () => Promise< boolean | undefined >;
};
const storeDispatch = dispatch( storeKey ) as unknown as {
	setCurrentUser: ( user: { ID: number } ) => Promise< unknown >;
};

describe( 'restoring the minimized state', () => {
	it( 'minimizes the Help Center once the user is known, when a page asked before that', async () => {
		// The user's preferences say they left the Help Center minimized.
		mockWpcomRequest.mockImplementation( ( { method }: { method?: string } ) =>
			Promise.resolve(
				method === 'PUT'
					? {}
					: { calypso_preferences: { help_center_open: true, help_center_minimized: true } }
			)
		);

		// Asked before the Help Center knows the user, so only local storage is read.
		expect( await storeResolveSelect.getIsMinimized() ).toBeFalsy();
		expect( mockWpcomRequest ).not.toHaveBeenCalled();

		await storeDispatch.setCurrentUser( { ID: 1 } );

		expect( await storeResolveSelect.getIsMinimized() ).toBe( true );
	} );
} );
