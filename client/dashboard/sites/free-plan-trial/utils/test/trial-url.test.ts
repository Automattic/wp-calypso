import { getFreePlanTrialUrl } from '../trial-url';

describe( 'getFreePlanTrialUrl', () => {
	test( 'opens the plans step and comes back to the page that offered the trial', () => {
		const url = new URL(
			getFreePlanTrialUrl( {
				siteSlug: 'example.wordpress.com',
				surface: 'overview',
				returnTo: '/sites/example.wordpress.com',
			} ),
			'https://wordpress.com'
		);

		expect( url.pathname ).toBe( '/setup/plan-upgrade' );
		expect( Object.fromEntries( url.searchParams ) ).toMatchObject( {
			siteSlug: 'example.wordpress.com',
			hide_free_plan: '1',
			hide_enterprise_plan: '1',
			source: 'free-plan-trial-overview',
			cancel_to: '/sites/example.wordpress.com',
			redirect_to: '/sites/example.wordpress.com',
		} );
	} );
} );
