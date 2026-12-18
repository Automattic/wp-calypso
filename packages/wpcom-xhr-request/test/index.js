import nock from 'nock';
import request from '../src';

const API = 'https://public-api.wordpress.com';

const send = ( path ) =>
	new Promise( ( resolve ) => {
		request( { path, method: 'post', apiVersion: '1.1', apiNamespace: undefined }, ( error ) =>
			resolve( error )
		);
	} );

describe( 'wpcom-xhr-request', () => {
	beforeAll( () => nock.disableNetConnect() );
	afterEach( () => nock.cleanAll() );
	afterAll( () => nock.enableNetConnect() );

	test.each( [
		'/jetpack-licensing/license/x\\..\\..\\other/site',
		'/agency/1/reports/../../../other/route',
		'/sites/x%2F..%2F..%2Fother/products',
		'/sites/a/%2E%2e/other',
		'/sites/1/items#?x=1',
		'/sites/1/x/.. ',
		'/read/search?q=a#b',
	] )( 'refuses to send a request whose path is %j', async ( path ) => {
		const scope = nock( API ).post( /.*/ ).reply( 200, {} );

		const error = await send( path );

		expect( error ).toMatchObject( {
			name: 'InvalidPathError',
			statusCode: 400,
			data: { status: 400 },
		} );
		expect( scope.isDone() ).toBe( false );
	} );

	test( 'returns a request that accepts progress handlers when it refuses a path', () => {
		const req = request( { path: '/sites/1/../other', method: 'post' }, () => {} );

		expect( () => {
			req.upload.onprogress = () => {};
			req.abort();
		} ).not.toThrow();
	} );

	test.each( [
		'/sites/12345/products',
		'/sites/example.wordpress.com/products',
		'/jetpack-licensing/license/JETPACK-ABC-123/site',
		'/sites/12345/activity/1700000000.123',
	] )( 'sends a request whose path is %j', async ( path ) => {
		const scope = nock( API ).post( `/rest/v1.1${ path }` ).reply( 200, {} );

		const error = await send( path );

		expect( error ).toBeNull();
		expect( scope.isDone() ).toBe( true );
	} );

	test( 'leaves the response headers off an error for a body that is not JSON', async () => {
		nock( API ).get( /.*/ ).reply( 200, 'Warning: something<br>{"ID":1}', {
			'Content-Type': 'application/json',
			'X-Upstream': 'internal',
		} );

		const error = await new Promise( ( resolve ) =>
			request( { path: '/themes/x', method: 'get' }, ( err ) => resolve( err ) )
		);

		expect( error ).toBeInstanceOf( SyntaxError );
		expect( error.headers ).toBeUndefined();
	} );
} );
