/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { browserLocation } from '@automattic/calypso-url';
import { updateLaunchpadSettings } from '@automattic/launchpad';
import { vi } from 'vitest';
import { skipLaunchpad } from '../skip-launchpad';

// Mock the data-stores module
vi.mock( '@automattic/launchpad', () => ( {
	updateLaunchpadSettings: vi.fn(),
} ) );

describe( 'skipLaunchpad', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'should update launchpad settings and redirect to siteId by default', async () => {
		await skipLaunchpad( { siteId: '123', siteSlug: null } );

		expect( updateLaunchpadSettings ).toHaveBeenCalledWith( '123', {
			launchpad_screen: 'skipped',
		} );
		expect( browserLocation.assign ).toHaveBeenCalledWith( '/home/123' );
	} );

	it( 'should update launchpad settings and redirect to siteSlug by default', async () => {
		await skipLaunchpad( { siteId: null, siteSlug: 'test-site' } );

		expect( updateLaunchpadSettings ).toHaveBeenCalledWith( 'test-site', {
			launchpad_screen: 'skipped',
		} );
		expect( browserLocation.assign ).toHaveBeenCalledWith( '/home/test-site' );
	} );

	it( 'should not redirect when redirectToHome is false', async () => {
		await skipLaunchpad( { siteId: '123', siteSlug: null, redirectToHome: false } );

		expect( updateLaunchpadSettings ).toHaveBeenCalledWith( '123', {
			launchpad_screen: 'skipped',
		} );
		expect( browserLocation.assign ).not.toHaveBeenCalled();
	} );
} );
