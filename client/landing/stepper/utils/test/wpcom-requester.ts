import { resetLocaleData, setLocaleData } from '@wordpress/i18n';
import { vi } from 'vitest';
import WPCOM from 'wpcom';
import { injectLocalization } from 'calypso/lib/wp/localization';
import { createWpcomRequester } from '../wpcom-requester';

type Callback = ( error: unknown, response: unknown ) => void;

function setup( error: unknown = null, response: unknown = { ok: true } ) {
	const get = vi.fn( ( _params: object, _query: object, callback: Callback ) =>
		callback( error, response )
	);
	const post = vi.fn(
		( _params: object, _query: object, _body: object | undefined, callback: Callback ) =>
			callback( error, response )
	);
	return { get, post, request: createWpcomRequester( { req: { get, post } } ) };
}

describe( 'createWpcomRequester', () => {
	afterEach( () => resetLocaleData() );

	it( 'sends a request without a method as a GET and resolves with the response', async () => {
		const { get, post, request } = setup( null, { ID: 123 } );

		await expect(
			request( { path: '/sites/123', apiVersion: '1.1', query: { force: 'wpcom' } } )
		).resolves.toEqual( { ID: 123 } );
		expect( get ).toHaveBeenCalledWith(
			{ path: '/sites/123', apiVersion: '1.1' },
			{ force: 'wpcom' },
			expect.any( Function )
		);
		expect( post ).not.toHaveBeenCalled();
	} );

	it( 'parses a string query', async () => {
		const { get, request } = setup();

		await request( { path: '/plans', query: 'coupon_code=a%20b&locale=fr' } );

		expect( get ).toHaveBeenCalledWith(
			{ path: '/plans' },
			{ coupon_code: 'a b', locale: 'fr' },
			expect.any( Function )
		);
	} );

	it( 'keeps a _locale from the path when the UI has another locale', async () => {
		setLocaleData( { '': { localeSlug: 'fr' } } );
		const send = vi.fn( ( _params: object, callback: Callback ) => callback( null, {} ) );
		const wpcom = WPCOM( send );
		injectLocalization( wpcom );
		const request = createWpcomRequester( wpcom );

		await request( {
			path: '/sites/123/theme-setup/?_locale=user',
			apiNamespace: 'wpcom/v2',
			method: 'POST',
		} );

		expect( send ).toHaveBeenCalledWith(
			expect.objectContaining( { method: 'POST', query: '_locale=user' } ),
			expect.any( Function )
		);
	} );

	// Without its own method, a PUT or DELETE to a wpcom/v2 endpoint would go out as a POST.
	it.each( [ 'POST', 'PUT', 'DELETE' ] )( 'keeps the method and body of a %s', async ( method ) => {
		const { get, post, request } = setup();
		const body = { is_checklist_dismissed: true };

		await request( { path: '/sites/123/launchpad', apiNamespace: 'wpcom/v2', method, body } );

		expect( post ).toHaveBeenCalledWith(
			{ path: '/sites/123/launchpad', apiNamespace: 'wpcom/v2', method },
			{},
			body,
			expect.any( Function )
		);
		expect( get ).not.toHaveBeenCalled();
	} );

	it( 'rejects with the error from the client', async () => {
		const error = new Error( 'authorization_required' );
		const { request } = setup( error );

		await expect( request( { path: '/me' } ) ).rejects.toBe( error );
	} );
} );
