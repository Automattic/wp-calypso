/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import {
	mockDomain,
	mockSites,
	renderRoute,
	testDomain,
} from '../../../../../../../test-utils/render-route';
import '..';

describe( '/domains/$domainName/transfer/other-site', () => {
	beforeEach( () => {
		mockDomain();
		mockSites( [] );
	} );

	test( 'renders', async () => {
		renderRoute( `/domains/${ testDomain.domain }/transfer/other-site` );

		expect(
			await screen.findByRole( 'heading', { name: 'Attach to another site' } )
		).toBeVisible();
	} );
} );
