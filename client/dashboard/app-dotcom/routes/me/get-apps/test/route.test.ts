/**
 * @vitest-environment jsdom
 */

import { waitFor } from '@testing-library/react';
import { mockUserSettings, renderRoute } from '../../../../../test-utils/render-route';

describe( '/me/get-apps', () => {
	test( 'redirects to the apps landing page', async () => {
		mockUserSettings();

		const { router } = renderRoute( '/me/get-apps' );
		vi.spyOn( router, 'navigate' ).mockResolvedValue();

		await waitFor( () =>
			expect( router.navigate ).toHaveBeenCalledWith(
				expect.objectContaining( {
					href: 'https://apps.wordpress.com/',
					reloadDocument: true,
					replace: true,
				} )
			)
		);
	} );
} );
