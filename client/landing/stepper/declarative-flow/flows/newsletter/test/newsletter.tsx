/**
 * @vitest-environment jsdom
 */
import { waitFor } from '@testing-library/react';
import { resolveSelect } from '@wordpress/data';
import { type Mock, vi } from 'vitest';
import { clearSignupCompleteFlowName, clearSignupCompleteSlug } from 'calypso/signup/storageUtils';
import { STEPS } from '../../../internals/steps';
import { ProcessingResult } from '../../../internals/steps-repository/processing-step/constants';
import { runFlowNavigation } from '../../../test/helpers';
import newsletterFlow from '../newsletter';

// Spreading the real module drops its getters, which the data stores need when they register.
vi.mock( '@wordpress/data', async () => {
	const actual = await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' );
	const resolveSelect = vi.fn();
	return new Proxy( actual, {
		get: ( target, key ) =>
			key === 'resolveSelect' ? resolveSelect : target[ key as keyof typeof target ],
	} );
} );

const ADMIN_URL = 'https://example.wordpress.com/wp-admin/';
const SITE_SETUP_URL = `${ ADMIN_URL }admin.php?page=site-setup-wp-admin`;

const mockSite = ( options?: Record< string, unknown > ) =>
	( resolveSelect as Mock ).mockReturnValue( {
		getSite: vi.fn().mockResolvedValue( options ? { options } : undefined ),
	} );

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( newsletterFlow, options, 'forward' );

describe( 'Newsletter Flow', () => {
	const originalLocation = window.location;

	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: {
				...originalLocation,
				assign: vi.fn(),
				replace: vi.fn(),
				href: 'https://wordpress.com/setup/newsletter',
			},
			writable: true,
			configurable: true,
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', {
			value: originalLocation,
			writable: true,
			configurable: true,
		} );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		clearSignupCompleteSlug();
		clearSignupCompleteFlowName();
	} );

	describe( 'after creating the site', () => {
		it( 'sends an AI Launchpad site straight to Site Setup', async () => {
			mockSite( { admin_url: ADMIN_URL, wpcom_ai_launchpad_enabled: true } );

			runNavigation( {
				from: STEPS.PROCESSING,
				dependencies: {
					processingResult: ProcessingResult.SUCCESS,
					siteId: 123,
					siteSlug: 'example.wordpress.com',
				},
			} );

			await waitFor( () =>
				expect( window.location.assign ).toHaveBeenCalledWith( SITE_SETUP_URL )
			);
		} );

		it( 'sends a paid site to checkout, returning to Site Setup', async () => {
			mockSite( { admin_url: ADMIN_URL, wpcom_ai_launchpad_enabled: true } );

			runNavigation( {
				from: STEPS.PROCESSING,
				dependencies: {
					processingResult: ProcessingResult.SUCCESS,
					siteId: 123,
					siteSlug: 'example.wordpress.com',
					goToCheckout: true,
				},
			} );

			await waitFor( () =>
				expect( window.location.assign ).toHaveBeenCalledWith(
					`/checkout/example.wordpress.com?redirect_to=${ encodeURIComponent(
						SITE_SETUP_URL
					) }&signup=1`
				)
			);
		} );

		it( 'celebrates a launch from the Launchpad on the site’s Dashboard', () => {
			runNavigation( {
				from: STEPS.PROCESSING,
				dependencies: {
					processingResult: ProcessingResult.SUCCESS,
					siteId: 123,
					siteSlug: 'example.wordpress.com',
					goToHome: true,
				},
			} );

			expect( window.location.replace ).toHaveBeenCalledWith(
				'https://example.wordpress.com/wp-admin/?celebrate-launch=true'
			);
		} );

		it( 'sends a site without the AI Launchpad to its home', async () => {
			mockSite( { admin_url: ADMIN_URL } );

			runNavigation( {
				from: STEPS.PROCESSING,
				dependencies: {
					processingResult: ProcessingResult.SUCCESS,
					siteId: 123,
					siteSlug: 'example.wordpress.com',
				},
			} );

			await waitFor( () =>
				expect( window.location.assign ).toHaveBeenCalledWith( '/home/example.wordpress.com' )
			);
		} );

		it( 'falls back to the home of the site ID when the site cannot be loaded', async () => {
			mockSite();

			runNavigation( {
				from: STEPS.PROCESSING,
				dependencies: { processingResult: ProcessingResult.SUCCESS, siteId: 123 },
			} );

			await waitFor( () => expect( window.location.assign ).toHaveBeenCalledWith( '/home/123' ) );
		} );

		it.each( [
			[ 'site creation failed', { processingResult: ProcessingResult.FAILURE } ],
			[ 'there was nothing to process', { processingResult: ProcessingResult.NO_ACTION } ],
			[ 'no site came back', { processingResult: ProcessingResult.SUCCESS } ],
		] )( 'shows the error step when %s', ( _, dependencies ) => {
			const destination = runNavigation( { from: STEPS.PROCESSING, dependencies } );

			expect( destination ).toMatchDestination( { step: STEPS.ERROR, query: null } );
			expect( window.location.assign ).not.toHaveBeenCalled();
		} );
	} );
} );
