/**
 * @vitest-environment jsdom
 */

import { agencyQuery, queryClient } from '@automattic/api-queries';
import nock from 'nock';
import { AgencyAccountMismatchError } from '../../../agency/lib/signup-redirect-loop';
import { a4aLink } from '../../../utils/link';
import { rootRoute } from '../root';

const API_ROOT = 'https://public-api.wordpress.com';

function runRootGuard( pathname: string ) {
	const beforeLoad = rootRoute.options.beforeLoad as unknown as ( options: {
		cause: string;
		context: { config: { supports: { agency: boolean } } };
		location: { pathname: string };
	} ) => Promise< void >;

	return beforeLoad( {
		cause: 'stay',
		context: { config: { supports: { agency: true } } },
		location: { pathname },
	} ).catch( ( error: unknown ) => error );
}

function replyWithNoAgency() {
	// The dashboard asks twice before sending a user to signup.
	nock( API_ROOT ).get( '/wpcom/v2/agency' ).query( true ).reply( 200, { is_client_user: false } );
	nock( API_ROOT ).get( '/wpcom/v2/agency' ).query( true ).reply( 200, { is_client_user: false } );
}

describe( 'rootRoute signup redirect', () => {
	beforeEach( () => {
		queryClient.clear();
		window.sessionStorage.clear();
	} );

	afterEach( () => {
		nock.cleanAll();
		vi.useRealTimers();
	} );

	test( 'checks a cached "no agency" answer again before sending the user to signup', async () => {
		queryClient.setQueryData( agencyQuery().queryKey, { isClientUser: false, hasAgency: false } );
		nock( API_ROOT )
			.get( '/wpcom/v2/agency' )
			.query( true )
			.reply( 200, [ { id: 5 } ] );

		await expect( runRootGuard( '/overview' ) ).resolves.toBeUndefined();
	} );

	test( 'stops instead of going to signup again when signup sent the user straight back', async () => {
		replyWithNoAgency();
		expect( await runRootGuard( '/overview' ) ).toMatchObject( {
			options: { href: a4aLink( '/signup' ) },
		} );

		queryClient.clear();
		replyWithNoAgency();
		expect( await runRootGuard( '/overview' ) ).toBeInstanceOf( AgencyAccountMismatchError );
	} );

	test( 'sends the user to signup again once the last trip is not recent', async () => {
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		replyWithNoAgency();
		await runRootGuard( '/overview' );

		vi.setSystemTime( Date.now() + 2 * 60 * 1000 );
		queryClient.clear();
		replyWithNoAgency();
		expect( await runRootGuard( '/overview' ) ).toMatchObject( {
			options: { href: a4aLink( '/signup' ) },
		} );
	} );
} );
