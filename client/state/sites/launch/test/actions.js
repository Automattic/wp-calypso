/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { SITE_LAUNCH } from 'calypso/state/action-types';
import {
	launchSite,
	launchSiteOrRedirectToLaunchSignupFlow,
} from 'calypso/state/sites/launch/actions';

vi.mock( 'calypso/state/selectors/is-unlaunched-site', () => ( { default: () => true } ) );
vi.mock( 'calypso/state/sites/domains/selectors', () => ( {
	getDomainsBySiteId: () => [ { domain: 'example.wordpress.com' } ],
} ) );
vi.mock( 'calypso/state/sites/plans/selectors/is-site-big-sky-trial', () => ( {
	default: () => false,
} ) );
vi.mock( 'calypso/state/sites/plans/selectors', () => ( {
	isSiteOnHostingTrial: () => false,
} ) );
vi.mock( 'calypso/state/sites/selectors', () => ( {
	getSiteSlug: () => 'example.wordpress.com',
	isCurrentPlanPaid: () => false,
} ) );

describe( 'actions', () => {
	describe( '#launchSite', () => {
		test( 'should return an action when a site is launched', () => {
			const action = launchSite( 123 );
			expect( action ).toEqual( {
				type: SITE_LAUNCH,
				siteId: 123,
				meta: {
					dataLayer: {
						requestKey: 'SITE_LAUNCH-123',
						trackRequest: true,
					},
				},
			} );
		} );
	} );

	describe( '#launchSiteOrRedirectToLaunchSignupFlow', () => {
		beforeEach( () => {
			vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		} );

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		test( 'should redirect an unlaunched free site to the Stepper launch-site flow', () => {
			const dispatch = vi.fn();

			launchSiteOrRedirectToLaunchSignupFlow( 1, 'my-home', 'My Site' )( dispatch, () => ( {} ) );

			expect( browserLocation.assign ).toHaveBeenCalledTimes( 1 );
			const url = new URL(
				vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ],
				'https://wordpress.com'
			);
			expect( url.pathname ).toBe( '/setup/launch-site' );
			expect( url.searchParams.get( 'siteSlug' ) ).toBe( 'example.wordpress.com' );
			expect( url.searchParams.get( 'source' ) ).toBe( 'my-home' );
			expect( url.searchParams.get( 'new' ) ).toBe( 'My Site' );
			expect( url.searchParams.has( 'hide_initial_query' ) ).toBe( false );
			expect( dispatch ).not.toHaveBeenCalled();
		} );
	} );
} );
