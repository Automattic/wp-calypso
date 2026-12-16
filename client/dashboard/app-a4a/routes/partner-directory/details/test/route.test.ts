/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockAgency,
	mockWooCountryRegions,
	renderRoute,
	testAgency,
} from '../../../../../test-utils/render-route';
import '../../../../../agency/partner-directory/details';
import '../../../../../agency/partner-directory/layout';
import '../../../../../agency/layout';
import type { Agency } from '@automattic/api-core';

describe( '/partner-directory/details', () => {
	test( 'renders', async () => {
		mockAgency( {
			...testAgency,
			partner_directory: { allowed: true },
			profile: { partner_directory_application: { directories: [ { status: 'approved' } ] } },
		} as Agency );

		mockWooCountryRegions();

		renderRoute( '/partner-directory/details', { app: 'a4a' } );

		expect( await screen.findByRole( 'heading', { name: 'Agency details' } ) ).toBeVisible();
	} );
} );
