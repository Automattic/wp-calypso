/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { redirectToNewsletter } from '../controller';

let mockIsJetpackCloud = false;

vi.mock( '@automattic/calypso-router', () =>
	( ( m ) => ( { ...m, default: m } ) )( { current: '' } )
);
vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( {
	__esModule: true,
	default: () => mockIsJetpackCloud,
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );

const SITE_ID = 1;
const ADMIN_URL = 'https://example.com/wp-admin/';
const SUBSCRIBERS_URL = `${ ADMIN_URL }admin.php?page=jetpack-newsletter&p=%2F%3Ftab%3Dsubscribers`;

function makeContext( {
	siteId = SITE_ID,
	jetpack = false,
	jetpackConnection = jetpack,
	isAtomic = false,
	jetpackVersion,
	adminUrl = ADMIN_URL,
	subscriberId,
	path = '/subscribers/example.com',
} = {} ) {
	page.current = path;

	return {
		path,
		params: { domain: 'example.com', subscriberId },
		store: {
			getState: () => ( {
				ui: { selectedSiteId: siteId },
				sites: {
					items: {
						[ siteId ]: {
							ID: siteId,
							URL: 'https://example.com',
							jetpack,
							jetpack_connection: jetpackConnection,
							options: {
								admin_url: adminUrl,
								is_wpcom_atomic: isAtomic,
								jetpack_version: jetpackVersion,
							},
						},
					},
				},
			} ),
		},
	};
}

describe( 'redirectToNewsletter()', () => {
	let replace;

	beforeEach( () => {
		vi.clearAllMocks();
		mockIsJetpackCloud = false;
		wpcom.req.get.mockResolvedValue( { connected: true } );
		window.sessionStorage.clear();
		replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		window.history.replaceState( null, '', '/' );
	} );

	test( 'sends a WordPress.com site to the Subscribers tab in wp-admin', async () => {
		const next = vi.fn();

		await redirectToNewsletter( makeContext(), next );

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'carries a numeric subscriber id into the route', async () => {
		await redirectToNewsletter( makeContext( { subscriberId: '944012532' } ), vi.fn() );

		expect( replace ).toHaveBeenCalledWith(
			`${ ADMIN_URL }admin.php?page=jetpack-newsletter&p=%2F%3Ftab%3Dsubscribers%26subscriber%3D944012532`
		);
	} );

	test( 'ignores a subscriber id that is not an id', async () => {
		await redirectToNewsletter( makeContext( { subscriberId: 'external-7' } ), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'carries an Add subscribers fragment through to the Newsletter page', async () => {
		window.history.replaceState( null, '', '#add-subscribers' );

		await redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( `${ SUBSCRIBERS_URL }#add-subscribers` );
	} );

	test( 'normalises the fragment this screen appended for itself', async () => {
		window.history.replaceState( null, '', '#add-subscribers?method=upload' );

		await redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( `${ SUBSCRIBERS_URL }#add-subscribers` );
	} );

	test( 'drops a fragment the Newsletter page knows nothing about', async () => {
		window.history.replaceState( null, '', '#somewhere-else' );

		await redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'renders for self-hosted Jetpack below 16.1, which has no wp-admin page yet', async () => {
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.0' } ), next );

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	test( 'renders rather than redirecting to itself when wp-admin is unknown', async () => {
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { adminUrl: null } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	test( 'renders on Jetpack Cloud, which still serves this screen', async () => {
		mockIsJetpackCloud = true;
		const next = vi.fn();

		await redirectToNewsletter( makeContext(), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	test( 'keeps a disconnected self-hosted site on this page without checking its connection', async () => {
		const next = vi.fn();

		await redirectToNewsletter(
			makeContext( { jetpack: false, jetpackConnection: true, jetpackVersion: '16.1' } ),
			next
		);

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'WordPress.com has no connection for it', () => ( { connected: false } ) ],
		[ 'it did not answer', () => ( { connected: false, inconclusive: true } ) ],
		[ 'XML-RPC is blocked', () => ( { connected: false, error_code: 'xmlrpc_request_blocked' } ) ],
		[
			'SSL verification failed',
			() => ( { connected: false, error_code: 'wpcom_ssl_verification_failed' } ),
		],
		[ 'the check failed', () => Promise.reject( new Error( 'unauthorized' ) ) ],
	] )( 'keeps a self-hosted site on this page when %s', async ( _, connectionTest ) => {
		wpcom.req.get.mockImplementation( async () => connectionTest() );
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );

		expect( wpcom.req.get ).toHaveBeenCalledWith( {
			path: `/jetpack-blogs/${ SITE_ID }/test-connection`,
			apiVersion: '1.1',
		} );
		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'redirects a connected self-hosted Jetpack 16.1+ site and checks once every 10 minutes', async () => {
		vi.useFakeTimers();
		const next = vi.fn();
		const redirect = ( siteId = SITE_ID ) =>
			redirectToNewsletter(
				makeContext( { siteId, jetpack: true, jetpackVersion: '16.1' } ),
				next
			);

		await redirect();
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 1 );
		expect( wpcom.req.get ).toHaveBeenCalledWith( {
			path: `/jetpack-blogs/${ SITE_ID }/test-connection`,
			apiVersion: '1.1',
		} );
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
		expect( vi.getTimerCount() ).toBe( 0 );

		vi.advanceTimersByTime( 10 * 60 * 1000 - 1 );
		await redirect();
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 1 );
		expect( replace ).toHaveBeenCalledTimes( 2 );

		await redirect( 2 );
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 2 );
		expect( wpcom.req.get ).toHaveBeenLastCalledWith( {
			path: '/jetpack-blogs/2/test-connection',
			apiVersion: '1.1',
		} );

		vi.advanceTimersByTime( 1 );
		await redirect();
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 3 );
		expect( replace ).toHaveBeenCalledTimes( 4 );
	} );

	test( 'still checks connection when sessionStorage is unavailable', async () => {
		vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );
		vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
			throw new Error( 'blocked' );
		} );
		const next = vi.fn();

		wpcom.req.get.mockResolvedValueOnce( { connected: false } ).mockResolvedValueOnce( {
			connected: true,
		} );

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( replace ).not.toHaveBeenCalled();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'does not cache a failed connection check', async () => {
		wpcom.req.get.mockResolvedValueOnce( { connected: false } ).mockResolvedValueOnce( {
			connected: true,
		} );
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );
		expect( next ).toHaveBeenCalledTimes( 1 );
		expect( replace ).not.toHaveBeenCalled();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );
		expect( wpcom.req.get ).toHaveBeenCalledTimes( 2 );
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'keeps a self-hosted site whose check takes too long on this page', async () => {
		vi.useFakeTimers();
		wpcom.req.get.mockReturnValue( new Promise( () => {} ) );
		const next = vi.fn();

		const redirect = redirectToNewsletter(
			makeContext( { jetpack: true, jetpackVersion: '16.1' } ),
			next
		);
		await vi.advanceTimersByTimeAsync( 4999 );
		expect( next ).not.toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync( 1 );
		await redirect;

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test.each( [
		[ 'connected', { connected: true } ],
		[ 'disconnected', { connected: false } ],
	] )( 'does nothing when the user navigates away during a %s check', async ( _, result ) => {
		wpcom.req.get.mockImplementation( async () => {
			page.current = '/home/example.com';
			return result;
		} );
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'does not check an Atomic site', async () => {
		const next = vi.fn();

		await redirectToNewsletter(
			makeContext( { jetpack: true, isAtomic: true, jetpackVersion: '16.1' } ),
			next
		);

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
	} );
} );
