import { vi } from 'vitest';
import client, { createClient } from '../client';
const request = vi.hoisted( () => vi.fn() );

vi.mock( 'wpcom', () => ( { default: () => ( { request } ) } ) );
vi.mock( 'wpcom-proxy-request', () => ( { default: vi.fn() } ) );

it( 'waits for proxy access before returning the shared widget client', async () => {
	let grantAccess;
	request.mockReturnValue(
		new Promise( ( resolve ) => {
			grantAccess = resolve;
		} )
	);
	const ready = vi.fn();
	const startup = createClient().then( ready );
	await Promise.resolve();
	expect( request ).toHaveBeenCalledWith( { metaAPI: { accessAllUsersBlogs: true } } );
	expect( ready ).not.toHaveBeenCalled();
	grantAccess();
	await startup;
	expect( client.request ).toBe( request );
	expect( ready ).toHaveBeenCalledWith( client );
} );
