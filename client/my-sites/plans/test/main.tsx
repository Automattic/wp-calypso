/**
 * @vitest-environment jsdom
 */
import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import {
	PLAN_FREE,
	PLAN_PERSONAL,
	PLAN_PERSONAL_MONTHLY,
	PLAN_STUDENT,
} from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { useCurrentPlan } from '@automattic/data-stores/src/plans';
import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import TrackComponentView from 'calypso/lib/analytics/track-component-view';
import PlansFeaturesMain from 'calypso/my-sites/plans-features-main';
import purchasesReducer from 'calypso/state/purchases/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import PlansWrapper from '../main';

vi.mock( '@automattic/calypso-config' );
vi.mock( '@automattic/calypso-router', () => ( { default: { redirect: vi.fn() } } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/query-site-purchases', () => ( { default: vi.fn() } ) );
vi.mock( 'calypso/components/data/query-products-list', () => ( { default: vi.fn() } ) );
vi.mock( '@automattic/data-stores/src/plans/hooks/use-current-plan', () => ( {
	default: vi.fn(),
} ) );
vi.mock( 'calypso/my-sites/plans-features-main', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/lib/analytics/track-component-view', () => ( { default: vi.fn( () => null ) } ) );

const SITE_ID = 1;

const initialState = {
	sites: {
		items: {
			[ SITE_ID ]: {
				ID: SITE_ID,
				slug: 'example.wordpress.com',
				plan: { product_slug: PLAN_STUDENT, user_is_owner: true },
			},
		},
	},
	ui: { selectedSiteId: SITE_ID },
	currentUser: { capabilities: { [ SITE_ID ]: { manage_options: true } } },
};

describe( 'Plans page', () => {
	beforeAll( () => {
		window.scrollTo = vi.fn();
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( isEnabled ).mockReturnValue( false );
		vi.mocked( useCurrentPlan ).mockReturnValue( { productSlug: PLAN_STUDENT } as never );
	} );

	it( 'passes the checkout attribution to the student plans grid', () => {
		renderWithProvider(
			<PlansWrapper
				context={ { path: '/plans/example.wordpress.com' } as never }
				checkoutAttribution={ { source: 'wp_ai_credits', aiSessionId: 'abc123' } }
			/>,
			{ initialState, reducers: { ui: uiReducer, purchases: purchasesReducer } }
		);

		expect( PlansFeaturesMain ).toHaveBeenCalled();
		expect( vi.mocked( PlansFeaturesMain ).mock.lastCall?.[ 0 ] ).toMatchObject( {
			intent: 'plans-student',
			checkoutAttribution: { source: 'wp_ai_credits', aiSessionId: 'abc123' },
		} );
	} );

	it.each( [
		[ 'a standing preview', [ { blog_id: SITE_ID, site_slug: 'example.wordpress.com' } ], true ],
		[ 'an ordinary Atomic site on Free', [], undefined ],
	] )( 'adjusts checkout only for a preview (%s)', ( _, previewSites, isPreview ) => {
		vi.mocked( useCurrentPlan ).mockReturnValue( { productSlug: PLAN_FREE } as never );
		const queryClient = new QueryClient();
		queryClient.setQueryData( wowFunnelPendingQuery().queryKey, {
			pending: false,
			preview_sites: previewSites,
		} );

		renderWithProvider(
			<PlansWrapper context={ { path: '/plans/example.wordpress.com' } as never } />,
			{
				initialState: {
					...initialState,
					sites: {
						items: {
							[ SITE_ID ]: {
								...initialState.sites.items[ SITE_ID ],
								URL: 'https://example.wordpress.com',
								plan: { product_slug: PLAN_FREE, user_is_owner: true },
								options: { is_wpcom_atomic: true },
							},
						},
					},
				},
				reducers: { ui: uiReducer, purchases: purchasesReducer },
				queryClient,
			}
		);

		expect( vi.mocked( PlansFeaturesMain ).mock.lastCall?.[ 0 ] ).toMatchObject( {
			hideFreePlan: isPreview,
			redirectTo: isPreview
				? 'https://example.wordpress.com/wp-admin/?celebrate-launch=true'
				: undefined,
		} );
	} );

	it.each( [
		[ 'source=wp_ai_credits', '/plans/yearly/example.wordpress.com?source=wp_ai_credits' ],
		[ '', '/plans/yearly/example.wordpress.com' ],
	] )(
		'keeps the query (%j) when sending a site on an annual plan from monthly to yearly',
		( querystring, expectedPath ) => {
			vi.mocked( useCurrentPlan ).mockReturnValue( { productSlug: PLAN_PERSONAL } as never );

			renderWithProvider(
				<PlansWrapper
					context={
						{
							path: `/plans/monthly/example.wordpress.com${ querystring ? `?${ querystring }` : '' }`,
							querystring,
						} as never
					}
					intervalType="monthly"
				/>,
				{
					initialState: {
						...initialState,
						sites: {
							items: {
								[ SITE_ID ]: {
									...initialState.sites.items[ SITE_ID ],
									URL: 'https://example.wordpress.com',
									plan: { product_slug: PLAN_PERSONAL, user_is_owner: true },
								},
							},
							plans: {
								[ SITE_ID ]: { data: [ { currentPlan: true, productSlug: PLAN_PERSONAL } ] },
							},
						},
					},
					reducers: { ui: uiReducer, purchases: purchasesReducer },
				}
			);

			expect( page.redirect ).toHaveBeenCalledWith( expectedPath );
		}
	);

	it.each( [
		[ 'stays on monthly', true, true, false ],
		[ 'goes to yearly without the scheduled term change flag', false, true, true ],
		[ 'goes to yearly when no monthly plan can be scheduled', true, false, true ],
	] )(
		'a site on an annual plan that can switch to monthly at renewal %s',
		( _, isFlagEnabled, isDelayedDowngradeAvailable, shouldRedirect ) => {
			vi.mocked( isEnabled ).mockImplementation(
				( flag ) => isFlagEnabled && flag === 'plans/scheduled-term-change'
			);
			vi.mocked( useCurrentPlan ).mockReturnValue( { productSlug: PLAN_PERSONAL } as never );

			renderWithProvider(
				<PlansWrapper
					context={ { path: '/plans/monthly/example.wordpress.com', querystring: '' } as never }
					intervalType="monthly"
				/>,
				{
					initialState: {
						...initialState,
						sites: {
							items: {
								[ SITE_ID ]: {
									...initialState.sites.items[ SITE_ID ],
									URL: 'https://example.wordpress.com',
									plan: { product_slug: PLAN_PERSONAL, user_is_owner: true },
								},
							},
							plans: {
								[ SITE_ID ]: {
									data: [
										{ currentPlan: true, productSlug: PLAN_PERSONAL, interval: 365 },
										{
											productSlug: PLAN_PERSONAL_MONTHLY,
											interval: 31,
											isDelayedDowngradeAvailable,
										},
									],
								},
							},
						},
					},
					reducers: { ui: uiReducer, purchases: purchasesReducer },
				}
			);

			expect( page.redirect ).toHaveBeenCalledTimes( shouldRedirect ? 1 : 0 );
		}
	);

	it.each( [
		[
			'where the visit came from',
			{ source: 'wp_ai_credits', aiSessionId: 'abc123' },
			{ source: 'wp_ai_credits', ai_session_id: 'abc123' },
		],
		[ 'none without attribution', undefined, { source: 'none', ai_session_id: 'none' } ],
	] )( 'records %s in the plans view event', ( _, checkoutAttribution, expected ) => {
		vi.mocked( useCurrentPlan ).mockReturnValue( { productSlug: PLAN_FREE } as never );
		const queryClient = new QueryClient();
		queryClient.setQueryData( wowFunnelPendingQuery().queryKey, {
			pending: false,
			preview_sites: [],
		} );

		renderWithProvider(
			<PlansWrapper
				context={ { path: '/plans/example.wordpress.com' } as never }
				checkoutAttribution={ checkoutAttribution }
			/>,
			{
				initialState: {
					...initialState,
					sites: {
						items: {
							[ SITE_ID ]: {
								...initialState.sites.items[ SITE_ID ],
								URL: 'https://example.wordpress.com',
								plan: { product_slug: PLAN_FREE, user_is_owner: true },
							},
						},
					},
				},
				reducers: { ui: uiReducer, purchases: purchasesReducer },
				queryClient,
			}
		);

		const viewEvent = vi
			.mocked( TrackComponentView )
			.mock.calls.find( ( [ props ] ) => props.eventName === 'calypso_plans_view' );
		expect( viewEvent?.[ 0 ].eventProperties ).toMatchObject( expected );
	} );
} );
