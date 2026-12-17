/**
 * @vitest-environment jsdom
 */
import { recordTracksEvent } from '@automattic/calypso-analytics';
import {
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PREMIUM,
	PLAN_PREMIUM_MONTHLY,
	PLAN_WOO_HOSTED_BASIC,
	PLAN_WOO_HOSTED_PRO,
} from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { renderHook } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import useGenerateActionCallback from '../use-generate-action-callback';
import type { CheckoutAttribution } from '../use-generate-action-callback';

const { mockState, setNewMessagingChat, mockLocale } = vi.hoisted( () => ( {
	mockState: { sites: { plans: {} as Record< number, { data: unknown[] } > } },
	setNewMessagingChat: vi.fn(),
	mockLocale: { isEnglish: true },
} ) );

vi.mock( '@automattic/calypso-router', () => ( { default: vi.fn() } ) );
vi.mock( '@automattic/calypso-analytics', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( '@automattic/help-center/src/stores', () => ( { HELP_CENTER_STORE: 'help-center' } ) );
vi.mock( '@automattic/i18n-utils', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/i18n-utils' ) >() ),
	useIsEnglishLocale: () => mockLocale.isEnglish,
} ) );
vi.mock( '@automattic/zendesk-client', () => ( {
	useCanConnectToZendeskMessaging: () => ( { data: true } ),
} ) );
vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@wordpress/data' ) >() ),
	useDispatch: () => ( { setNewMessagingChat, setNavigateToOdie: vi.fn() } ),
} ) );
vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: ( state: object ) => unknown ) => selector( mockState ),
} ) );
vi.mock( 'calypso/state/sites/selectors', () => ( {
	getSiteSlug: () => 'example.wordpress.com',
	getSiteUrl: () => 'https://example.wordpress.com',
	isCurrentPlanPaid: () => false,
} ) );
vi.mock( 'calypso/state/sites/plans/selectors', () => ( {
	isCurrentUserCurrentPlanOwner: () => true,
} ) );
vi.mock( 'calypso/my-sites/plans-features-main/hooks/use-free-trial-plan-slugs', () => ( {
	useFreeTrialPlanSlugs: () => ( {} ),
} ) );
vi.mock( '../use-current-plan-manage-href', () => ( { default: () => '/manage' } ) );
vi.mock( '../use-non-owner-handler', () => ( { useNonOwnerHandler: () => vi.fn() } ) );

/**
 * Click Personal on a free site's plans page and return the checkout URL it opens.
 */
async function upgradeToPersonal( props: {
	coupon?: string;
	redirectTo?: string;
	checkoutAttribution?: CheckoutAttribution;
} ): Promise< URL > {
	const { result } = renderHook( () =>
		useGenerateActionCallback( {
			currentPlan: { productSlug: PLAN_FREE } as never,
			eligibleForFreeHostingTrial: false,
			sitePlanSlug: PLAN_FREE,
			siteId: 1,
			...props,
		} )
	);

	await result.current( {
		planSlug: PLAN_PERSONAL,
		cartItemForPlan: { product_slug: PLAN_PERSONAL },
		availableForPurchase: true,
	} as never )();

	expect( page ).toHaveBeenCalledTimes( 1 );
	return new URL( ( page as unknown as Mock ).mock.calls[ 0 ][ 0 ], 'https://wordpress.com' );
}

describe( 'useGenerateActionCallback upgrade checkout URL', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'forwards purchase attribution to checkout', async () => {
		const url = await upgradeToPersonal( {
			coupon: 'SAVE10',
			redirectTo: '/home/example.wordpress.com',
			checkoutAttribution: { source: 'wpcom-mcp-plan-gate', aiSessionId: 'abc123' },
		} );

		expect( url.pathname ).toBe( `/checkout/example.wordpress.com/${ PLAN_PERSONAL }` );
		expect( Object.fromEntries( url.searchParams ) ).toEqual( {
			coupon: 'SAVE10',
			redirect_to: '/home/example.wordpress.com',
			source: 'wpcom-mcp-plan-gate',
			ai_session_id: 'abc123',
		} );
	} );

	it( 'forwards only the attribution that is present', async () => {
		const url = await upgradeToPersonal( {
			checkoutAttribution: { source: 'wpcom-mcp-plan-gate', aiSessionId: '' },
		} );

		expect( Object.fromEntries( url.searchParams ) ).toEqual( { source: 'wpcom-mcp-plan-gate' } );
	} );

	it( 'adds no attribution when none arrived', async () => {
		const url = await upgradeToPersonal( { checkoutAttribution: {} } );

		expect( url.search ).toBe( '' );
	} );
} );

describe( 'useGenerateActionCallback upgrade click event', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'records where the visit came from', async () => {
		await upgradeToPersonal( {
			checkoutAttribution: { source: 'wp_ai_credits', aiSessionId: 'abc123' },
		} );

		expect( recordTracksEvent ).toHaveBeenCalledWith( 'calypso_plan_features_upgrade_click', {
			current_plan: PLAN_FREE,
			upgrading_to: PLAN_PERSONAL,
			saw_free_trial_offer: false,
			source: 'wp_ai_credits',
			ai_session_id: 'abc123',
		} );
	} );

	it.each( [
		[ 'no attribution', undefined ],
		[ 'empty values', { source: '', aiSessionId: '' } ],
	] )( 'records none for %s', async ( _, checkoutAttribution ) => {
		await upgradeToPersonal( { checkoutAttribution } );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_plan_features_upgrade_click',
			expect.objectContaining( { source: 'none', ai_session_id: 'none' } )
		);
	} );
} );

describe( 'useGenerateActionCallback downgrades', () => {
	// Without it, a Woo Hosted store picking a lower plan is sent to checkout instead of support.
	it( 'sends a Woo Hosted store picking a lower plan to support, not checkout', async () => {
		vi.clearAllMocks();
		const { result } = renderHook( () =>
			useGenerateActionCallback( {
				currentPlan: { productSlug: PLAN_WOO_HOSTED_PRO } as never,
				eligibleForFreeHostingTrial: false,
				flowName: 'plan-upgrade',
				intent: 'plans-woo-hosted',
				sitePlanSlug: PLAN_WOO_HOSTED_PRO,
				siteId: 1,
			} )
		);

		await result.current( {
			planSlug: PLAN_WOO_HOSTED_BASIC,
			cartItemForPlan: { product_slug: PLAN_WOO_HOSTED_BASIC },
			availableForPurchase: false,
		} as never )();

		expect( page ).not.toHaveBeenCalled();
	} );
} );

describe( 'useGenerateActionCallback term changes limited to once every 12 months', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockState.sites.plans = {};
		mockLocale.isEnglish = true;
	} );

	async function clickLimitedPremiumMonthly( showModalAndExit = vi.fn() ) {
		mockState.sites.plans = {
			1: {
				data: [
					{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
					{
						productSlug: PLAN_PREMIUM_MONTHLY,
						productName: 'WordPress.com Premium',
						interval: 31,
						availableForDowngrade: true,
						isTermChangeLimited: true,
					},
				],
			},
		};
		const { result } = renderHook( () =>
			useGenerateActionCallback( {
				currentPlan: { productSlug: PLAN_PREMIUM } as never,
				eligibleForFreeHostingTrial: false,
				sitePlanSlug: PLAN_PREMIUM,
				siteId: 1,
				showModalAndExit,
			} )
		);

		await result.current( {
			planSlug: PLAN_PREMIUM_MONTHLY,
			cartItemForPlan: { product_slug: PLAN_PREMIUM_MONTHLY },
			availableForPurchase: false,
		} as never )();
	}

	it( 'opens a support chat instead of the downgrade modals', async () => {
		const showModalAndExit = vi.fn();
		await clickLimitedPremiumMonthly( showModalAndExit );

		expect( showModalAndExit ).not.toHaveBeenCalled();
		expect( page ).not.toHaveBeenCalled();
		expect( setNewMessagingChat ).toHaveBeenCalledWith( {
			initialMessage: 'I would like to change my plan to WordPress.com Premium (monthly).',
			siteUrl: 'https://example.wordpress.com',
		} );
	} );

	it( 'falls back to the translated downgrade message until the new one is translated', async () => {
		mockLocale.isEnglish = false;
		await clickLimitedPremiumMonthly();

		expect( setNewMessagingChat ).toHaveBeenCalledWith( {
			initialMessage: 'I would like to downgrade my plan to WordPress.com Premium (monthly).',
			siteUrl: 'https://example.wordpress.com',
		} );
	} );

	it( 'leaves a change that is not limited to the downgrade modals', async () => {
		mockState.sites.plans = {
			1: {
				data: [
					{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
					{
						productSlug: PLAN_PREMIUM_MONTHLY,
						interval: 31,
						availableForDowngrade: true,
						isDelayedDowngradeAvailable: true,
						isTermChangeLimited: false,
					},
				],
			},
		};
		const showModalAndExit = vi.fn( () => true );
		const { result } = renderHook( () =>
			useGenerateActionCallback( {
				currentPlan: { productSlug: PLAN_PREMIUM } as never,
				eligibleForFreeHostingTrial: false,
				sitePlanSlug: PLAN_PREMIUM,
				siteId: 1,
				showModalAndExit,
			} )
		);

		await result.current( {
			planSlug: PLAN_PREMIUM_MONTHLY,
			cartItemForPlan: { product_slug: PLAN_PREMIUM_MONTHLY },
			availableForPurchase: false,
		} as never )();

		expect( showModalAndExit ).toHaveBeenCalledWith( PLAN_PREMIUM_MONTHLY );
		expect( setNewMessagingChat ).not.toHaveBeenCalled();
	} );
} );
