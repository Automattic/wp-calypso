/**
 * @vitest-environment jsdom
 */

import { createRouter } from '@tanstack/react-router';
import nock from 'nock';
import '../../../test-utils';
import { createAgencyRoutes } from '../../../app-a4a/routes/tree';
import { rootRoute } from '../root';

const API_ROOT = 'https://public-api.wordpress.com';

function matchInviteUrl( pathname: string, search: Record< string, unknown > ) {
	const router = createRouter( {
		routeTree: rootRoute.addChildren( createAgencyRoutes() ),
		basepath: '/',
	} as never ) as unknown as {
		matchRoutes: ( location: {
			pathname: string;
			search: Record< string, unknown >;
		} ) => Array< { routeId: string; search: Record< string, unknown > } >;
	};

	return router.matchRoutes( { pathname, search } );
}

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
	} );
}

describe( 'agencyTeamAcceptInviteRoute', () => {
	test( 'matches the address the invitation email links to', () => {
		const matches = matchInviteUrl( '/team/invite/accept', {
			agency_id: '5',
			invite_id: '7',
			secret: 'a-secret',
		} );

		expect( matches.at( -1 ) ).toMatchObject( {
			routeId: '/team/invite/accept',
			search: { agency_id: 5, invite_id: 7, secret: 'a-secret' },
		} );
	} );

	test( 'lets a user with no agency through to the invite', async () => {
		nock( API_ROOT )
			.get( '/wpcom/v2/agency' )
			.query( true )
			.reply( 200, { is_client_user: false } );

		await expect( runRootGuard( '/team/invite/accept' ) ).resolves.toBeUndefined();
	} );
} );
