/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { renderRoute } from '../../../../../../test-utils/render-route';
import '../../../../../../agency/team/accept-invite';

describe( '/team/invite/accept', () => {
	test( 'renders', async () => {
		renderRoute( '/team/invite/accept', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Accept team invite' } ) ).toBeVisible();
	} );
} );
