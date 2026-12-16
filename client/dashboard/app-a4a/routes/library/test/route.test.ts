/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute } from '../../../../test-utils/render-route';
import '../../../../agency/resources/learn';
import '../../../../agency/layout';

describe( '/library', () => {
	test( 'renders', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/agency/resources/v2' )
			.query( true )
			.reply( 200, { results: [] } );

		renderRoute( '/library', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Library' } ) ).toBeVisible();
	} );
} );
