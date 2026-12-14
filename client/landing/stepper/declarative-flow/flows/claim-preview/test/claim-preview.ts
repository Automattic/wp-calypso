/**
 * @vitest-environment jsdom
 */
import { getClaimedLaunchUrl } from '../claim-preview';

describe( 'getClaimedLaunchUrl', () => {
	it( 'keeps a launch flow link on this host and marks the arrival', () => {
		expect(
			getClaimedLaunchUrl(
				'https://wordpress.com/setup/launch-site?siteSlug=example.wpcomstaging.com&hide_free_plan=1'
			)
		).toBe( '/setup/launch-site?siteSlug=example.wpcomstaging.com&hide_free_plan=1&claimed=1' );
	} );

	it( 'leaves any other link whole', () => {
		expect( getClaimedLaunchUrl( 'https://example.com/elsewhere' ) ).toBe(
			'https://example.com/elsewhere?claimed=1'
		);
	} );
} );
