/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { renderRoute } from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/exclusive-offers', () => {
	test( 'renders', async () => {
		renderRoute( '/exclusive-offers', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Exclusive offers' } ) ).toBeVisible();
	} );
} );
