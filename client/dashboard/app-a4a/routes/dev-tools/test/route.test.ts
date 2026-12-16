/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { renderRoute } from '../../../../test-utils/render-route';
import '..';
import '../../layout';

describe( '/dev-tools', () => {
	test( 'renders', async () => {
		renderRoute( '/dev-tools', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Developer tools' } ) ).toBeVisible();
	} );
} );
