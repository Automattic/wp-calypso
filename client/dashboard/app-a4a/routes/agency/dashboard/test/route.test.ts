/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import { screen } from '@testing-library/react';
import { renderRoute } from '../../../../../test-utils/render-route';
import '../../../../../agency/dashboard-opt-in';
import '../../../../../agency/layout';

describe( '/agency/dashboard', () => {
	afterEach( () => {
		config.disable( 'a4a-dashboard-opt-in' );
	} );

	test( 'renders', async () => {
		config.enable( 'a4a-dashboard-opt-in' );

		renderRoute( '/agency/dashboard', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Classic dashboard' } ) ).toBeVisible();
	} );
} );
