/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockAgency, renderRoute, testAgency } from '../../../../test-utils/render-route';
import '../../../../agency/partner-directory';
import '../../../../agency/partner-directory/layout';
import '../../../../agency/layout';
import type { Agency } from '@automattic/api-core';

describe( '/partner-directory', () => {
	test( 'renders', async () => {
		mockAgency( { ...testAgency, partner_directory: { allowed: true } } as Agency );

		renderRoute( '/partner-directory', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Partner Directories' } ) ).toBeVisible();
	} );
} );
