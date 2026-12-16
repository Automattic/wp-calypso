/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import nock from 'nock';
import { renderRoute } from '../../../../../../test-utils/render-route';
import '../../../../../../agency/marketplace/purchases/crm-downloads';
import '../../../../../../agency/layout';

describe( '/purchases/crm-downloads/$licenseKey', () => {
	test( 'renders', async () => {
		nock( 'https://devapp.jetpackcrm.com' ).get( '/api/extensions' ).reply( 200, {} );

		renderRoute( '/purchases/crm-downloads/jetpack-complete_abc123', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'CRM downloads' } ) ).toBeVisible();
	} );
} );
