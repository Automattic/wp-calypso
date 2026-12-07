/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockPreferences, mockDomain, renderRoute } from '../../../../test-utils/render-route';
import '../../../../../../domains/domain-glue-records';
import '../../../../../../domains/domain-glue-records/error';

describe( '/domains/$domainName/glue-records', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/domains/glue-records/example.com/' )
			.query( true )
			.reply( 200, [] );
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com/glue-records' );

		expect( await screen.findByRole( 'heading', { name: 'Glue records' } ) ).toBeVisible();
	} );
} );
