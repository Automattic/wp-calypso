/**
 * @vitest-environment jsdom
 */

import { waitFor } from '@testing-library/react';
import {
	mockLocationReplace,
	mockUserSettings,
	renderRoute,
} from '../../../../../test-utils/render-route';

describe( '/me/get-apps', () => {
	test( 'redirects to the apps landing page', async () => {
		mockUserSettings();
		const replace = mockLocationReplace();

		renderRoute( '/me/get-apps' );

		await waitFor( () => expect( replace ).toHaveBeenCalledWith( 'https://apps.wordpress.com/' ) );
	} );
} );
