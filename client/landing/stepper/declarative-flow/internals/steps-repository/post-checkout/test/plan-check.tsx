/**
 * @vitest-environment jsdom
 */
import { fetchSiteAutomatedTransfersEligibility } from '@automattic/api-core';
import { QueryClient } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { initiateThemeTransfer } from 'calypso/state/themes/actions';
import { mockStepProps, renderStep } from '../../test/helpers';
import PostCheckoutOnboarding from '../post-checkout-onboarding';
import { createTransferIntent } from '../transfer-intent';

const mockSetPendingAction = vi.fn();

// A spread would read every export while these modules are still loading, as in the main test file.
const { withOverrides } = vi.hoisted( () => ( {
	withOverrides: ( actual: Record< string, unknown >, overrides: Record< string, unknown > ) =>
		new Proxy( actual, {
			get: ( target, key: string ) => ( key in overrides ? overrides[ key ] : target[ key ] ),
		} ),
} ) );

vi.mock( '@automattic/api-core', async () =>
	withOverrides(
		await vi.importActual< typeof import( '@automattic/api-core' ) >( '@automattic/api-core' ),
		{ fetchSiteAutomatedTransfersEligibility: vi.fn() }
	)
);

vi.mock( '@automattic/api-queries', async () =>
	withOverrides(
		await vi.importActual< typeof import( '@automattic/api-queries' ) >(
			'@automattic/api-queries'
		),
		{
			siteBySlugQuery: ( siteSlug: string ) => ( {
				queryKey: [ 'site-by-slug', siteSlug ],
				queryFn: async () => ( {
					ID: 123,
					slug: siteSlug,
					plan: { product_slug: 'starter-plan', features: { active: [] } },
				} ),
			} ),
		}
	)
);

vi.mock( '@wordpress/data', async () =>
	withOverrides( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ), {
		useSelect: ( selector: ( select: () => unknown ) => unknown ) =>
			selector(
				() =>
					new Proxy( { getGoals: () => [] } as Record< string, () => unknown >, {
						get: ( target, key: string ) => target[ key ] ?? ( () => undefined ),
					} )
			),
		useDispatch: () => ( { setPendingAction: mockSetPendingAction } ),
	} )
);

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'automattic/onboard',
	SITE_STORE: 'automattic/site',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-slug-param', () => ( {
	useSiteSlugParam: () => 'example.wordpress.com',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-data', () => ( {
	useSiteData: () => ( { siteId: 123 } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-marketplace-theme-products', () => ( {
	useMarketplaceThemeProducts: () => ( { isLoading: false, isError: false } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-transfer-status-query', () => ( {
	useSiteTransferStatusQuery: () => ( {
		data: { isTransferring: false },
		isLoading: false,
		isError: false,
	} ),
} ) );

vi.mock( 'calypso/state/themes/actions', () => ( { initiateThemeTransfer: vi.fn() } ) );

describe( 'PostCheckoutOnboarding with the real plan check', () => {
	it( 'starts the transfer for a plugin whose purchase has not reached the site yet', async () => {
		vi.mocked( fetchSiteAutomatedTransfersEligibility ).mockResolvedValue( {
			is_eligible: false,
			errors: [ { code: 'no_business_plan', message: '' } ],
			warnings: { subdomains: [] },
		} );
		// Ends the pending action here, before it starts polling the transfer.
		vi.mocked( initiateThemeTransfer ).mockImplementation( () => {
			throw new Error( 'transfer requested' );
		} );
		const props = mockStepProps( { flow: 'onboarding', stepName: 'post-checkout-onboarding' } );
		renderStep( <PostCheckoutOnboarding { ...props } />, {
			queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
			initialEntry: `/setup/onboarding/post-checkout-onboarding?ref=woo-hosting-solutions-flow&transfer_intent=${ createTransferIntent() }`,
		} );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
		await expect( mockSetPendingAction.mock.calls[ 0 ][ 0 ]() ).rejects.toThrow(
			'transfer requested'
		);
		expect( initiateThemeTransfer ).toHaveBeenCalledWith(
			123,
			null,
			'woocommerce',
			'',
			'onboarding'
		);
	} );
} );
