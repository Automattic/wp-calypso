/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { mockAgency, renderRoute, testAgency } from '../../../../test-utils/render-route';
import '../../../../agency/earn/payout-settings';
import '../../../../agency/layout';

describe( '/payout-settings', () => {
	test( 'renders', async () => {
		mockAgency( { ...testAgency, approval_status: 'approved' } );

		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/agency/${ testAgency.id }/tipalti` )
			.query( true )
			.reply( 200, {} );
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/agency/embeds/tipalti' )
			.query( true )
			.reply( 200, {} );

		renderRoute( '/payout-settings', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Payout settings' } ) ).toBeVisible();
	} );
} );
