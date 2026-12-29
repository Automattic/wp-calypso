/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { redirectToNewsletter } from '../controller';

let mockIsJetpackCloud = false;

vi.mock( '@automattic/calypso-router', () => ( { default: { current: '' } } ) );
vi.mock( 'calypso/lib/jetpack/is-jetpack-cloud', () => ( {
	__esModule: true,
	default: () => mockIsJetpackCloud,
} ) );
vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );

const SITE_ID = 1;
const ADMIN_URL = 'https://example.com/wp-admin/';
const SUBSCRIBERS_URL = `${ ADMIN_URL }admin.php?page=jetpack-newsletter&p=%2F%3Ftab%3Dsubscribers`;

function makeContext( {
	jetpack = false,
	jetpackConnection = jetpack,
	isWpcomFlex = false,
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
				ui: { selectedSiteId: SITE_ID },
				sites: {
					items: {
						[ SITE_ID ]: {
							ID: SITE_ID,
							URL: 'https://example.com',
							jetpack,
							jetpack_connection: jetpackConnection,
							is_wpcom_flex: isWpcomFlex,
							options: { admin_url: adminUrl, jetpack_version: jetpackVersion },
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

	test( 'sends a WordPress.com site to the Subscribers tab in wp-admin', () => {
		const next = vi.fn();

		redirectToNewsletter( makeContext(), next );

		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'carries a numeric subscriber id into the route', () => {
		redirectToNewsletter( makeContext( { subscriberId: '944012532' } ), vi.fn() );

		expect( replace ).toHaveBeenCalledWith(
			`${ ADMIN_URL }admin.php?page=jetpack-newsletter&p=%2F%3Ftab%3Dsubscribers%26subscriber%3D944012532`
		);
	} );

	test( 'ignores a subscriber id that is not an id', () => {
		redirectToNewsletter( makeContext( { subscriberId: 'external-7' } ), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'carries an Add subscribers fragment through to the Newsletter page', () => {
		window.history.replaceState( null, '', '#add-subscribers' );

		redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( `${ SUBSCRIBERS_URL }#add-subscribers` );
	} );

	test( 'normalises the fragment this screen appended for itself', () => {
		window.history.replaceState( null, '', '#add-subscribers?method=upload' );

		redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( `${ SUBSCRIBERS_URL }#add-subscribers` );
	} );

	test( 'drops a fragment the Newsletter page knows nothing about', () => {
		window.history.replaceState( null, '', '#somewhere-else' );

		redirectToNewsletter( makeContext(), vi.fn() );

		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test( 'renders for self-hosted Jetpack below 16.1, which has no wp-admin page yet', () => {
		const next = vi.fn();

		redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.0' } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	test( 'renders rather than redirecting to itself when wp-admin is unknown', () => {
		const next = vi.fn();

		redirectToNewsletter( makeContext( { adminUrl: null } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	test( 'renders on Jetpack Cloud, which still serves this screen', () => {
		mockIsJetpackCloud = true;
		const next = vi.fn();

		redirectToNewsletter( makeContext(), next );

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

	test( 'redirects a connected self-hosted Jetpack 16.1+ site after checking its connection', async () => {
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );

		expect( wpcom.req.get ).toHaveBeenCalledWith( {
			path: `/jetpack-blogs/${ SITE_ID }/test-connection`,
			apiVersion: '1.1',
		} );
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'reuses a cached connected check on repeat visits', async () => {
		const context = makeContext( { jetpack: true, jetpackVersion: '16.1' } );
		await redirectToNewsletter( context, vi.fn() );
		vi.clearAllMocks();

		await redirectToNewsletter( context, vi.fn() );

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
	} );

	test.each( [
		[ 'XML-RPC is blocked', () => ( { connected: false, error_code: 'xmlrpc_request_blocked' } ) ],
		[ 'the check errors', () => Promise.reject( new Error( 'unauthorized' ) ) ],
	] )( 'keeps a self-hosted site on this page when %s', async ( _, connectionTest ) => {
		wpcom.req.get.mockImplementation( async () => connectionTest() );
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'keeps a self-hosted site on this page when the check times out', async () => {
		vi.useFakeTimers();
		wpcom.req.get.mockReturnValue( new Promise( () => {} ) );
		const next = vi.fn();

		const redirect = redirectToNewsletter(
			makeContext( { jetpack: true, jetpackVersion: '16.1' } ),
			next
		);
		await vi.advanceTimersByTimeAsync( 5000 );
		await redirect;

		expect( next ).toHaveBeenCalled();
		expect( replace ).not.toHaveBeenCalled();
	} );

	test( 'does nothing when the user navigates away during the check', async () => {
		wpcom.req.get.mockImplementation( async () => {
			page.current = '/home/example.com';
			return { connected: true };
		} );
		const next = vi.fn();

		await redirectToNewsletter( makeContext( { jetpack: true, jetpackVersion: '16.1' } ), next );

		expect( replace ).not.toHaveBeenCalled();
		expect( next ).not.toHaveBeenCalled();
	} );

	test( 'does not check a wpcom-hosted Jetpack site', async () => {
		const next = vi.fn();

		await redirectToNewsletter(
			makeContext( { jetpack: true, isWpcomFlex: true, jetpackVersion: '16.1' } ),
			next
		);

		expect( wpcom.req.get ).not.toHaveBeenCalled();
		expect( replace ).toHaveBeenCalledWith( SUBSCRIBERS_URL );
		expect( next ).not.toHaveBeenCalled();
	} );
} );
