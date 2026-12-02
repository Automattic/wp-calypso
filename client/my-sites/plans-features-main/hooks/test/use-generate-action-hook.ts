/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import {
	PLAN_BUSINESS,
	PLAN_BUSINESS_2_YEARS,
	PLAN_BUSINESS_3_YEARS,
	PLAN_BUSINESS_MONTHLY,
	PLAN_ECOMMERCE,
	PLAN_ENTERPRISE_GRID_WPCOM,
	PLAN_FREE,
	PLAN_HOSTING_TRIAL_MONTHLY,
	PLAN_PERSONAL,
	PLAN_PERSONAL_MONTHLY,
	PLAN_PREMIUM,
	PLAN_PREMIUM_2_YEARS,
	PLAN_PREMIUM_MONTHLY,
} from '@automattic/calypso-products';
import { Plans } from '@automattic/data-stores';
import { renderHook } from '@testing-library/react';
import { useSelector } from 'react-redux';
import { type Mock, vi } from 'vitest';
import { isScheduledTermChangeEnabled } from '../../scheduled-term-change';
import useGenerateActionHook from '../use-generate-action-hook';

/**
 * Default mock implementations
 */
vi.mock( 'react-redux', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( 'react-redux' ) >() ),
	useSelector: vi.fn(),
} ) );
vi.mock( '@automattic/data-stores', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/data-stores' ) >(
		'@automattic/data-stores'
	) ),
	Plans: {
		useCurrentPlan: vi.fn(),
		useCurrentPlanExpiryDate: vi.fn(),
		usePricingMetaForGridPlans: vi.fn(),
	},
} ) );
vi.mock( 'i18n-calypso', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		useTranslate: () => vi.fn( ( text ) => text ),
		localize: vi.fn(),
		translate: vi.fn(),
	} )
);
vi.mock( '@wordpress/data' );
vi.mock( '../use-generate-action-callback', () => ( { default: () => vi.fn() } ) );
vi.mock( '../../scheduled-term-change', async () => ( {
	...( await vi.importActual< typeof import( '../../scheduled-term-change' ) >(
		'../../scheduled-term-change'
	) ),
	isScheduledTermChangeEnabled: vi.fn(),
} ) );

describe( 'useGenerateActionHook', () => {
	const mockSiteId = 100;
	const currentPlanIsOwnerMockSelector = ( selector ) =>
		selector( {
			ui: {},
			sites: {
				items: {
					[ mockSiteId ]: {
						plan: {
							product_id: 1000,
						},
					},
				},
				plans: {
					[ mockSiteId ]: {
						data: [
							{
								currentPlan: true,
								userIsOwner: true,
							},
						],
					},
				},
			},
		} );

	const currentPlanIsNotOwnerMockSelector = ( selector ) =>
		selector( {
			ui: {},
			sites: {
				items: {
					[ mockSiteId ]: {
						plan: {
							product_id: 1000,
						},
					},
				},
				plans: {
					[ mockSiteId ]: {
						data: [
							{
								currentPlan: true,
								userIsOwner: false,
							},
						],
					},
				},
			},
		} );

	beforeEach( () => {
		vi.resetAllMocks();

		( useSelector as Mock ).mockImplementation( ( selector ) =>
			selector( {
				ui: {},
				sites: {
					items: [],
				},
				route: {
					query: {
						current: {
							get_domain: null,
						},
					},
				},
			} )
		);

		( Plans.useCurrentPlan as Mock ).mockImplementation( () => null );
		( Plans.usePricingMetaForGridPlans as Mock ).mockImplementation( () => ( {} ) );
	} );

	it( 'should handle enterprise plans', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_ENTERPRISE_GRID_WPCOM } );

		expect( action.primary.text ).toBe( 'Learn more' );
		expect( action.primary.status ).toBe( 'enabled' );
	} );

	it( 'should handle launch page actions for free plan', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: true } )
		);

		const action = result.current( { planSlug: PLAN_FREE } );

		expect( action.primary.text ).toBe( 'Keep this plan' );
	} );

	it( 'should handle launch page actions for paid plans with sticky buttons', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: true } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS,
			isStuck: true,
			isLargeCurrency: false,
			planTitle: 'Business',
			priceString: '$300',
		} );

		// The assertion is okay since we don't actually run the translate function
		expect( action.primary.text ).toBe( 'Select %(plan)s ⋅ %(priceString)s' );
	} );

	it.each( [
		[ true, true, 'Select %(plan)s {{span}}%(priceString)s{{/span}}' ],
		[ false, true, 'Select %(plan)s' ],
		[ false, false, 'Select %(plan)s' ],
	] )(
		'should render launch prices with sticky=%s and large currency=%s',
		( isStuck, isLargeCurrency, expectedText ) => {
			const { result } = renderHook( () =>
				useGenerateActionHook( { isInSignup: false, isLaunchPage: true } )
			);
			const action = result.current( {
				planSlug: PLAN_BUSINESS,
				isStuck,
				isLargeCurrency,
				planTitle: 'Business',
				priceString: '$100.50',
			} );
			expect( action.primary.text ).toBe( expectedText );
		}
	);

	it( 'should handle signup actions for free trial', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: true, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS, isFreeTrialAction: true } );

		expect( action.primary.text ).toBe( 'Try for free' );
	} );

	it( 'should handle signup actions for free plan', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: true, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_FREE } );

		expect( action.primary.text ).toBe( 'Start with Free' );
	} );

	/**
	 * Disable free hosting trials - see pMz3w-k4H-p2#comment-119368
	 * See https://github.com/Automattic/wp-calypso/pull/102861
	 * for how to restore this test.
	 */
	it.skip( 'should handle signup actions for business plan with ineligible free hosting trial', () => {
		( useSelector as Mock ).mockImplementation( ( selector ) =>
			selector( {
				ui: {},
				current_user: {
					had_hosting_trial: true,
				},
				sites: {
					items: [],
				},
			} )
		);
		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: true,
				isLaunchPage: false,
				plansIntent: 'plans-new-hosted-site',
			} )
		);
		const action = result.current( { planSlug: PLAN_BUSINESS } );

		expect( action.postButtonText ).toBe( "You've already used your free trial! Thanks!" );
	} );

	it( 'should handle signup actions for plans with sticky buttons and isLargeCurrency as false', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: true, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS,
			isStuck: true,
			isLargeCurrency: false,
		} );

		// The assertion is okay since we don't actually run the translate function
		expect( action.primary.text ).toBe( 'Get %(plan)s ⋅ %(priceString)s' );
	} );

	it( 'should handle signup actions for plans with sticky buttons and isLargeCurrency as true', () => {
		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: true, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS,
			isStuck: true,
			isLargeCurrency: true,
		} );

		expect( action.primary.text ).toBe( 'Get %(plan)s {{span}}%(priceString)s{{/span}}' );
	} );

	it( 'should handle current free plan', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( { planSlug: PLAN_FREE } );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_FREE } );

		expect( action.primary.text ).toBe( 'Manage add-ons' );
		expect( action.primary.status ).toBe( 'enabled' );
	} );

	it( 'should handle upgrade with sticky buttons', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_PERSONAL,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS,
			availableForPurchase: true,
			isStuck: true,
			priceString: '$300',
		} );

		expect( action.primary.text ).toBe( 'Upgrade ⋅ %(priceString)s' );
	} );

	it( 'should handle upgrade to longer billing period - annual', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS,
			availableForPurchase: true,
		} );

		expect( action.primary.text ).toBe( 'Upgrade to Yearly' );
	} );

	it( 'should handle upgrade to longer billing period - Biennial', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS_2_YEARS,
			availableForPurchase: true,
		} );

		expect( action.primary.text ).toBe( 'Upgrade to Biennial' );
	} );

	it( 'should handle upgrade to longer billing period - Triennial', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( {
			planSlug: PLAN_BUSINESS_3_YEARS,
			availableForPurchase: true,
		} );

		expect( action.primary.text ).toBe( 'Upgrade to Triennial' );
	} );

	it( 'should handle current plan for plan owner', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS,
		} );
		( useSelector as Mock ).mockImplementation( currentPlanIsOwnerMockSelector );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				siteId: mockSiteId,
			} )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS } );

		expect( action.primary.text ).toBe( 'Manage plan' );
	} );

	it( 'should handle current plan for non-plan owner', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS,
		} );
		( useSelector as Mock ).mockImplementation( currentPlanIsNotOwnerMockSelector );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				siteId: mockSiteId,
			} )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS } );

		expect( action.primary.text ).toBe( 'View plan' );
	} );

	it( 'should handle expired current plan for plan owner', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS,
		} );
		( useSelector as Mock ).mockImplementation( currentPlanIsOwnerMockSelector );
		( Plans.useCurrentPlanExpiryDate as Mock ).mockReturnValue( new Date( Date.now() - 86400000 ) ); // yesterday

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				siteId: mockSiteId,
			} )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS } );

		expect( action.primary.text ).toBe( 'Renew plan' );
	} );

	it( 'should handle current plan for domainFromHomeUpsellFlow', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS,
		} );
		( useSelector as Mock ).mockImplementation( ( selector ) =>
			selector( {
				ui: {},
				sites: {
					items: [],
				},
				route: {
					query: {
						current: {
							get_domain: 'mockdomain',
						},
					},
				},
			} )
		);

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS } );

		expect( action.primary.text ).toBe( 'Keep my plan' );
	} );

	it( 'should handle higher plan for non-plan owner', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_BUSINESS,
		} );
		( useSelector as Mock ).mockImplementation( currentPlanIsNotOwnerMockSelector );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				siteId: mockSiteId,
			} )
		);

		const action = result.current( { planSlug: PLAN_ECOMMERCE, availableForPurchase: true } );

		expect( action.primary.text ).toBe( 'Upgrade' );
	} );

	it( 'should handle business trial upgrade', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_HOSTING_TRIAL_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( { isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_BUSINESS, availableForPurchase: true } );

		expect( action.primary.text ).toBe( 'Get %(plan)s' );
	} );

	it( 'should handle downgrade actions', () => {
		( useSelector as Mock ).mockImplementation( ( selector ) =>
			selector( {
				ui: {},
				sites: {
					items: [],
					plans: {
						[ mockSiteId ]: {
							data: [
								{
									productSlug: PLAN_PERSONAL,
									availableForDowngrade: true,
								},
							],
						},
					},
				},
				route: {
					query: {
						current: {
							get_domain: null,
						},
					},
				},
			} )
		);

		const { result } = renderHook( () =>
			useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
		);

		const action = result.current( { planSlug: PLAN_PERSONAL, availableForPurchase: false } );

		expect( action.primary.text ).toBe( 'Downgrade' );
		expect( action.primary.variant ).toBe( 'secondary' );
	} );
	it( 'should offer a term upgrade on the current plan tier in the plans-upgrade intent', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_PERSONAL_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				plansIntent: 'plans-upgrade',
			} )
		);

		const action = result.current( {
			planSlug: PLAN_PERSONAL,
			availableForPurchase: true,
		} );

		expect( action.primary.text ).toBe( 'Upgrade to Yearly' );
		expect( action.primary.status ).toBe( 'enabled' );
	} );

	it( 'should show the current plan as owned in the plans-upgrade intent when the term matches', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_PERSONAL_MONTHLY,
		} );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				plansIntent: 'plans-upgrade',
			} )
		);

		const action = result.current( { planSlug: PLAN_PERSONAL_MONTHLY } );

		expect( action.primary.text ).toBe( 'Your plan' );
		expect( action.primary.status ).toBe( 'disabled' );
	} );

	it( 'should offer a higher tier at the same term in the plans-upgrade intent', () => {
		( Plans.useCurrentPlan as Mock ).mockReturnValue( {
			planSlug: PLAN_PERSONAL_MONTHLY,
		} );
		( useSelector as Mock ).mockImplementation( currentPlanIsOwnerMockSelector );

		const { result } = renderHook( () =>
			useGenerateActionHook( {
				isInSignup: false,
				isLaunchPage: false,
				siteId: mockSiteId,
				plansIntent: 'plans-upgrade',
			} )
		);

		const action = result.current( {
			planSlug: PLAN_PREMIUM_MONTHLY,
			availableForPurchase: true,
		} );

		expect( action.primary.text ).toBe( 'Upgrade' );
		expect( action.primary.status ).toBe( 'enabled' );
	} );

	describe( 'scheduled term changes', () => {
		const scheduledOnly = {
			availableForDowngrade: true,
			isDelayedDowngradeAvailable: true,
			isInstantDowngradeAvailable: false,
		};
		const mockSitePlans = ( data ) =>
			( useSelector as Mock ).mockImplementation( ( selector ) =>
				selector( {
					ui: {},
					sites: { items: [], plans: { [ mockSiteId ]: { data } } },
					route: { query: { current: { get_domain: null } } },
				} )
			);

		beforeEach( () => {
			( isScheduledTermChangeEnabled as Mock ).mockReturnValue( true );
		} );

		it( 'offers a shorter term as a change at renewal', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{ productSlug: PLAN_PREMIUM_MONTHLY, interval: 31, ...scheduledOnly },
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );

			expect( action.primary.text ).toBe( 'Switch at renewal' );
			expect( action.primary.variant ).toBe( 'secondary' );
		} );

		it( 'labels the monthly plan as a downgrade inside the refund window', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{
					productSlug: PLAN_PREMIUM_MONTHLY,
					interval: 31,
					...scheduledOnly,
					isInstantDowngradeAvailable: true,
				},
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );

			expect( action.primary.text ).toBe( 'Downgrade' );
		} );

		it( 'labels the monthly plan as a downgrade when the current plan has expired', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{
					productSlug: PLAN_PREMIUM_MONTHLY,
					interval: 31,
					...scheduledOnly,
					isDelayedDowngradeAvailable: false,
				},
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );

			expect( action.primary.text ).toBe( 'Downgrade' );
		} );

		it( 'offers support for a term change limited to once every 12 months', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true, userIsOwner: true },
				{
					productSlug: PLAN_PREMIUM_MONTHLY,
					interval: 31,
					availableForDowngrade: true,
					isDelayedDowngradeAvailable: false,
					isInstantDowngradeAvailable: false,
					isTermChangeLimited: true,
				},
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );

			expect( action.primary.text ).toBe( 'Contact support' );
			expect( action.primary.variant ).toBe( 'secondary' );
		} );

		it( 'labels a lower tier plan on the same billing term as a downgrade', () => {
			mockSitePlans( [
				{ productSlug: PLAN_BUSINESS, interval: 365, currentPlan: true },
				{ productSlug: PLAN_PREMIUM, interval: 365, ...scheduledOnly },
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( { planSlug: PLAN_PREMIUM, availableForPurchase: false } );

			expect( action.primary.text ).toBe( 'Downgrade' );
		} );

		it( 'keeps the downgrade label without the feature flag', () => {
			( isScheduledTermChangeEnabled as Mock ).mockReturnValue( false );
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{ productSlug: PLAN_PREMIUM_MONTHLY, interval: 31, ...scheduledOnly },
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );

			expect( action.primary.text ).toBe( 'Downgrade' );
		} );

		it( 'marks only the exact product a scheduled change lands on', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM_2_YEARS, interval: 730, currentPlan: true },
				{ productSlug: PLAN_PREMIUM, interval: 365, ...scheduledOnly },
				{ productSlug: PLAN_PREMIUM_MONTHLY, interval: 31, ...scheduledOnly },
			] );

			const { result } = renderHook( () =>
				useGenerateActionHook( {
					siteId: mockSiteId,
					isInSignup: false,
					isLaunchPage: false,
					isDelayedDowngradePending: true,
					delayedDowngradeToProductSlug: PLAN_PREMIUM_MONTHLY,
				} )
			);

			const target = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: false,
			} );
			expect( target.primary.text ).toBe( 'Changing at renewal' );
			expect( target.primary.status ).toBe( 'disabled' );

			const otherTerm = result.current( { planSlug: PLAN_PREMIUM, availableForPurchase: false } );
			expect( otherTerm.primary.text ).toBe( 'Switch at renewal' );
		} );

		it( 'replaces "Contact support" with a change at renewal for a scheduled-only target', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{ productSlug: PLAN_PREMIUM_MONTHLY, interval: 31, ...scheduledOnly },
			] );
			( Plans.useCurrentPlan as Mock ).mockReturnValue( { planSlug: PLAN_PREMIUM } );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_PREMIUM_MONTHLY,
				availableForPurchase: true,
				currentPlanBillingPeriod: 365,
				billingPeriod: 31,
			} );

			expect( action.primary.text ).toBe( 'Switch at renewal' );
		} );

		it( 'offers a higher tier on a shorter term now inside the refund window', () => {
			mockSitePlans( [
				{ productSlug: PLAN_PREMIUM, interval: 365, currentPlan: true },
				{
					productSlug: PLAN_BUSINESS_MONTHLY,
					interval: 31,
					...scheduledOnly,
					isInstantDowngradeAvailable: true,
				},
			] );
			( Plans.useCurrentPlan as Mock ).mockReturnValue( { planSlug: PLAN_PREMIUM } );

			const { result } = renderHook( () =>
				useGenerateActionHook( { siteId: mockSiteId, isInSignup: false, isLaunchPage: false } )
			);
			const action = result.current( {
				planSlug: PLAN_BUSINESS_MONTHLY,
				availableForPurchase: true,
				currentPlanBillingPeriod: 365,
				billingPeriod: 31,
			} );

			expect( action.primary.text ).toBe( 'Switch now' );
		} );
	} );
} );
