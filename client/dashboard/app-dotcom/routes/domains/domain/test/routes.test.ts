/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import { mockPreferences, mockDomain, renderRoute } from '../../../test-utils/render-route';
import '..';
import '../error';

describe( '/domains/$domainName', () => {
	beforeEach( () => {
		mockPreferences();
		mockDomain();
	} );

	test( 'renders', async () => {
		await renderRoute( '/domains/example.com' );

		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toHaveTextContent( 'example.com' );
	} );
} );
