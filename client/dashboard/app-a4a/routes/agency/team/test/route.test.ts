/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute, testAgency } from '../../../../../test-utils/render-route';
import '../../../../../agency/team';
import '../../../../../agency/layout';

describe( '/agency/team', () => {
	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/${ testAgency.id }/users` )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/${ testAgency.id }/user-invites` )
			.query( true )
			.reply( 200, [] );

		renderRoute( '/agency/team', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Team' } ) ).toBeVisible();
	} );
} );
