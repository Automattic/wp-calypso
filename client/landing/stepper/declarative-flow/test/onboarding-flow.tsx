/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - TODO: Fix TypeScript issues
import { PLAN_ECOMMERCE, PLAN_PREMIUM } from '@automattic/calypso-products';
import { ONBOARDING_FLOW } from '@automattic/onboarding';
import { dispatch } from '@wordpress/data';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import { WOO_HOSTING_SOLUTIONS_REF } from 'calypso/landing/stepper/constants';
import { addSurvicate } from 'calypso/lib/analytics/survicate';
import { retrieveSignupDestination } from 'calypso/signup/storageUtils';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ONBOARD_STORE } from '../../stores';
import onboarding from '../flows/onboarding/onboarding';
import { STEPS } from '../internals/steps';
import { hasTransferIntent } from '../internals/steps-repository/post-checkout/transfer-intent';
import { ProcessingResult } from '../internals/steps-repository/processing-step/constants';
import { renderFlow } from './helpers';

let mockSiteOptions: Record< string, unknown > = {};
// A lazy Proxy, not a spread of requireActual: eagerly spreading '@wordpress/data' here recurses
// into its own mock factory while the module is still initializing (via @wordpress/rich-text's
// store, which the flow pulls in transitively) and crashes before any test runs.
vi.mock( '@wordpress/data', async () => {
	const actualModule =
		await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' );

	return new Proxy( actualModule, {
		get: ( target, property ) => {
			if ( property === 'resolveSelect' ) {
				return () => ( {
					getSite: async () => ( {
						options: {
							admin_url: 'https://test-site.wordpress.com/wp-admin/',
							...mockSiteOptions,
						},
					} ),
				} );
			}
			return target[ property as keyof typeof target ];
		},
	} );
} );

const originalLocation = window.location;

vi.mock( '../../hooks/use-marketplace-theme-products', () => ( {
	useMarketplaceThemeProducts: () => ( {
		isLoading: false,
		selectedMarketplaceProduct: '',
		selectedMarketplaceProductCartItems: [],
		isMarketplaceThemeSubscriptionNeeded: false,
		isMarketplaceThemeSubscribed: false,
		isExternallyManagedThemeAvailable: false,
	} ),
} ) );

vi.mock( '../../hooks/use-simplified-onboarding', () => ( {
	isSimplifiedOnboarding: () => Promise.resolve( false ),
} ) );

vi.mock( 'calypso/lib/analytics/survicate', () => ( {
	addSurvicate: vi.fn(),
} ) );

// Only the plans-page experiment still uses ExPlat here; stub it so the flow's unconditional
// loadExperimentAssignment side effect never hits a real network fetch.
vi.mock( 'calypso/lib/explat', () => ( {
	loadExperimentAssignment: vi.fn( () => Promise.resolve( { variationName: null } ) ),
} ) );

describe( 'Onboarding Flow', () => {
	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: {
				assign: vi.fn(),
				replace: vi.fn(),
				pathname: '/setup/onboarding',
				search: '',
				href: 'http://wordpress.com/setup/onboarding',
			},
			writable: true,
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', originalLocation );
	} );

	beforeEach( () => {
		vi.resetAllMocks();
		mockSiteOptions = {};
	} );

	describe( 'Flow configuration', () => {
		it( 'should be configured as a signup flow', () => {
			expect( onboarding.name ).toBe( ONBOARDING_FLOW );
			expect( onboarding.isSignupFlow ).toBe( true );
		} );
	} );

	describe( 'Processing step navigation', () => {
		it( 'should redirect to home when hasPluginByGoal true and hasExternalTheme false', async () => {
			const { runUseStepNavigationSubmit } = renderFlow( onboarding );

			await runUseStepNavigationSubmit( {
				currentStep: STEPS.PROCESSING.slug,
				dependencies: {
					hasExternalTheme: false,
					hasPluginByGoal: true,
					siteSlug: 'test-site.wordpress.com',
					processingResult: ProcessingResult.SUCCESS,
				},
			} );

			// Wait for the next tick to allow async operations to complete
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( window.location.replace ).toHaveBeenCalledWith( '/home/test-site.wordpress.com' );
		} );

		it( 'should redirect to home when hasExternalTheme true', async () => {
			const { runUseStepNavigationSubmit } = renderFlow( onboarding );

			await runUseStepNavigationSubmit( {
				currentStep: STEPS.PROCESSING.slug,
				dependencies: {
					hasExternalTheme: true,
					siteSlug: 'test-site.wordpress.com',
					processingResult: ProcessingResult.SUCCESS,
				},
			} );

			// Wait for the next tick to allow async operations to complete
			await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

			expect( window.location.replace ).toHaveBeenCalledWith(
				'/home/test-site.wordpress.com?ref=onboarding'
			);
		} );

		describe( 'checkout back URLs', () => {
			const getCheckoutBackUrls = async ( currentURL?: string ) => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						siteId: 123,
						goToCheckout: true,
						processingResult: ProcessingResult.SUCCESS,
					},
				} );

				// Wait for the next tick to allow async operations to complete
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const checkoutUrl = new URL( window.location.replace.mock.calls[ 0 ][ 0 ], 'http://x' );
				expect( checkoutUrl.pathname ).toBe( '/checkout/test-site.wordpress.com' );
				const toPath = ( url: string | null ) => {
					const { pathname, search } = new URL( url ?? '' );
					return pathname + search;
				};
				return {
					plans: toPath( checkoutUrl.searchParams.get( 'checkoutBackUrl' ) ),
					domains: toPath( checkoutUrl.searchParams.get( 'checkoutBackUrlDomains' ) ),
				};
			};

			const PLANS_STEP = '/setup/onboarding/plans?siteSlug=test-site.wordpress.com';
			const DOMAINS_STEP = '/setup/onboarding/domains?siteSlug=test-site.wordpress.com';

			beforeEach( () => {
				dispatch( ONBOARD_STORE ).resetOnboardStore();
				dispatch( ONBOARD_STORE ).setPlanCartItem( { product_slug: PLAN_PREMIUM } );
			} );

			it( 'goes back to the plans step', async () => {
				expect( await getCheckoutBackUrls() ).toEqual( {
					plans: PLANS_STEP,
					domains: DOMAINS_STEP,
				} );
			} );

			it( 'goes back to the plans step when the post-checkout destination is customised', async () => {
				expect(
					await getCheckoutBackUrls( '/setup/onboarding/processing?playground=abc' )
				).toEqual( {
					plans: `${ PLANS_STEP }&playground=abc`,
					domains: `${ DOMAINS_STEP }&playground=abc`,
				} );
				expect( retrieveSignupDestination() ).toContain( '/setup/site-setup/importerPlayground' );
			} );

			// Back on a step without these, the run would forget its plan and the store it imports.
			it( 'keeps a Playground store run, on the domains step, when leaving checkout', async () => {
				dispatch( ONBOARD_STORE ).setPlanCartItem( { product_slug: PLAN_ECOMMERCE } );
				const processingUrl = '/setup/onboarding/processing?intent=woocommerce&playground=abc';
				const importerUrl =
					'/setup/site-setup/importerPlayground?siteSlug=test-site.wordpress.com&siteId=123&playground=abc&intent=woocommerce';

				expect( await getCheckoutBackUrls( processingUrl ) ).toEqual( {
					plans: `${ DOMAINS_STEP }&playground=abc&intent=woocommerce`,
					domains: `${ DOMAINS_STEP }&playground=abc&intent=woocommerce`,
				} );

				// Checkout can land on either: the importer reads the store from the URL.
				const checkoutUrl = new URL( window.location.replace.mock.calls[ 0 ][ 0 ], 'http://x' );
				expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe( importerUrl );
				expect( retrieveSignupDestination() ).toBe( importerUrl );
			} );

			it( 'goes back to the domains step when the plans step was skipped', async () => {
				expect(
					await getCheckoutBackUrls( `/setup/onboarding/processing?plan=${ PLAN_PREMIUM }` )
				).toEqual( {
					plans: DOMAINS_STEP,
					domains: DOMAINS_STEP,
				} );
			} );
		} );

		describe( 'post-checkout return URL', () => {
			const getReturnUrl = async () => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						siteId: 123,
						goToCheckout: true,
						processingResult: ProcessingResult.SUCCESS,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const checkoutUrl = new URL( window.location.replace.mock.calls[ 0 ][ 0 ], 'http://x' );
				return new URL( checkoutUrl.searchParams.get( 'redirect_to' ) ?? '', 'http://x' );
			};

			beforeEach( () => {
				dispatch( ONBOARD_STORE ).resetOnboardStore();
				dispatch( ONBOARD_STORE ).setPlanCartItem( { product_slug: PLAN_PREMIUM } );
			} );

			// Without the ID, a setup chooser choice made before the site loads hands
			// build-wow a site-spec URL with no siteId.
			it( 'carries the site ID to post-checkout onboarding', async () => {
				const returnUrl = await getReturnUrl();

				expect( returnUrl.pathname ).toBe( '/setup/onboarding/post-checkout-onboarding' );
				expect( returnUrl.searchParams.get( 'siteId' ) ).toBe( '123' );
			} );

			it( 'carries the site ID when processing is reloaded with nothing pending', async () => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL: '/setup/onboarding/processing?siteSlug=test-site.wordpress.com&siteId=123',
					dependencies: { processingResult: ProcessingResult.NO_ACTION },
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const resumeUrl = new URL( window.location.replace.mock.calls[ 0 ][ 0 ], 'http://x' );
				expect( resumeUrl.pathname ).toBe( '/setup/onboarding/post-checkout-onboarding' );
				expect( resumeUrl.searchParams.get( 'siteId' ) ).toBe( '123' );
			} );

			// Without it, post-checkout onboarding can't tell this tab came from our checkout, and
			// asks before starting a transfer the purchase needs.
			it( 'carries a transfer intent this tab stored to post-checkout onboarding', async () => {
				const returnUrl = await getReturnUrl();

				expect( hasTransferIntent( returnUrl.searchParams.get( 'transfer_intent' ) ) ).toBe( true );
			} );

			it( 'keeps the transfer intent when processing is reloaded with nothing pending', async () => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL:
						'/setup/onboarding/processing?siteSlug=test-site.wordpress.com&transfer_intent=abc',
					dependencies: { processingResult: ProcessingResult.NO_ACTION },
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const resumeUrl = new URL( window.location.replace.mock.calls[ 0 ][ 0 ], 'http://x' );
				expect( resumeUrl.searchParams.get( 'transfer_intent' ) ).toBe( 'abc' );
			} );
		} );

		describe( 'AI Launchpad and no-guidance destinations', () => {
			it( 'redirects to Site Setup wp-admin when AI Launchpad is enabled', async () => {
				mockSiteOptions = { wpcom_ai_launchpad_enabled: true };
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						processingResult: ProcessingResult.SUCCESS,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				expect( window.location.replace ).toHaveBeenCalledWith(
					'https://test-site.wordpress.com/wp-admin/admin.php?page=site-setup-wp-admin'
				);
			} );

			it( 'redirects to the wp-admin root when the site has no guidance', async () => {
				mockSiteOptions = { wpcom_ai_launchpad_no_guidance: true };
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						processingResult: ProcessingResult.SUCCESS,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				expect( window.location.replace ).toHaveBeenCalledWith(
					'https://test-site.wordpress.com/wp-admin/'
				);
			} );

			it( 'keeps a Woo Hosting Solutions referral on wc-admin even when AI Launchpad is enabled', async () => {
				mockSiteOptions = { wpcom_ai_launchpad_enabled: true };
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL: `/some-path?siteSlug=test-site.wordpress.com&ref=${ WOO_HOSTING_SOLUTIONS_REF }`,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						processingResult: ProcessingResult.SUCCESS,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				expect( window.location.replace ).toHaveBeenCalledWith(
					'https://test-site.wordpress.com/wp-admin/admin.php?page=wc-admin'
				);
			} );

			it( 'keeps the plans-step checkout back URL for a paid order on an AI Launchpad site', async () => {
				mockSiteOptions = { wpcom_ai_launchpad_enabled: true };
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						siteId: 123,
						processingResult: ProcessingResult.SUCCESS,
						goToCheckout: true,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const checkoutUrl = decodeURIComponent(
					( window.location.replace as Mock ).mock.calls[ 0 ][ 0 ]
				);
				expect( checkoutUrl ).toContain( '/checkout/test-site.wordpress.com' );
				expect( checkoutUrl ).toContain( 'checkoutBackUrl=' );
				expect( checkoutUrl ).toContain( '/setup/onboarding/plans' );
			} );
		} );

		describe( 'reblog destination', () => {
			const POST_URL = 'https://example.blog/2026/10/a-post/?utm_source=x&lang=es';
			const REBLOG_EDITOR = `/post/test-site.wordpress.com?url=${ encodeURIComponent( POST_URL ) }`;

			const finishProcessing = async ( dependencies: Record< string, unknown > ) => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL: `/setup/onboarding/processing?blog_post=${ encodeURIComponent( POST_URL ) }&ref=reblog`,
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						siteId: 123,
						processingResult: ProcessingResult.SUCCESS,
						...dependencies,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				return ( window.location.replace as Mock ).mock.calls[ 0 ][ 0 ];
			};

			// Without this, a free site eligible for the AI builder stops at the setup chooser.
			it( 'lands a free site in the editor with the post to reblog', async () => {
				expect( await finishProcessing( { postCheckoutBigSky: true } ) ).toBe( REBLOG_EDITOR );
			} );

			// Without this, checkout returns to the setup chooser and the post is lost.
			it( 'sends a paid site from checkout straight to the editor', async () => {
				const checkoutUrl = new URL( await finishProcessing( { goToCheckout: true } ), 'http://x' );

				expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe( REBLOG_EDITOR );
			} );

			// Without this, refreshing processing on the way back from checkout forgets the post.
			it( 'keeps the post when processing is reloaded with nothing pending', async () => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL: `/setup/onboarding/processing?siteSlug=test-site.wordpress.com&blog_post=${ encodeURIComponent(
						POST_URL
					) }`,
					dependencies: { processingResult: ProcessingResult.NO_ACTION },
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				const resumeUrl = new URL(
					( window.location.replace as Mock ).mock.calls[ 0 ][ 0 ],
					'http://x'
				);
				expect( resumeUrl.pathname ).toBe( '/setup/onboarding/post-checkout-onboarding' );
				expect( resumeUrl.searchParams.get( 'blog_post' ) ).toBe( POST_URL );
			} );

			// Without this, leaving checkout to change the plan or domain forgets the post.
			it( 'keeps the post on checkout back URLs', async () => {
				const checkoutUrl = new URL( await finishProcessing( { goToCheckout: true } ), 'http://x' );

				for ( const backUrl of [ 'checkoutBackUrl', 'checkoutBackUrlDomains' ] ) {
					const back = new URL( checkoutUrl.searchParams.get( backUrl ) ?? '' );
					expect( back.searchParams.get( 'blog_post' ) ).toBe( POST_URL );
					expect( back.searchParams.get( 'ref' ) ).toBe( 'reblog' );
				}
			} );
		} );

		describe( 'import destination', () => {
			const SITE_MIGRATION = '/setup/site-migration?siteSlug=test-site.wordpress.com';

			const finishProcessing = async ( dependencies: Record< string, unknown > ) => {
				const { runUseStepNavigationSubmit } = renderFlow( onboarding );

				await runUseStepNavigationSubmit( {
					currentStep: STEPS.PROCESSING.slug,
					currentURL: '/setup/onboarding/processing?flow=import',
					dependencies: {
						siteSlug: 'test-site.wordpress.com',
						siteId: 123,
						processingResult: ProcessingResult.SUCCESS,
						...dependencies,
					},
				} );
				await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

				return ( window.location.replace as Mock ).mock.calls[ 0 ][ 0 ];
			};

			// Without this, a free site stops at the setup chooser instead of bringing its content over.
			it( 'hands a free site to site migration', async () => {
				expect( await finishProcessing( { postCheckoutBigSky: true } ) ).toBe( SITE_MIGRATION );
			} );

			// Without this, checkout returns to the setup chooser.
			it( 'sends a paid site from checkout to site migration', async () => {
				const checkoutUrl = new URL( await finishProcessing( { goToCheckout: true } ), 'http://x' );

				expect( checkoutUrl.searchParams.get( 'redirect_to' ) ).toBe( SITE_MIGRATION );
			} );

			// Without this, leaving checkout to pick Free turns the import into plain onboarding.
			it( 'keeps the import on checkout back URLs', async () => {
				const checkoutUrl = new URL( await finishProcessing( { goToCheckout: true } ), 'http://x' );
				const back = new URL( checkoutUrl.searchParams.get( 'checkoutBackUrl' ) ?? '' );

				expect( back.searchParams.get( 'flow' ) ).toBe( 'import' );
			} );
		} );

		describe( 'Survicate side effect', () => {
			it( 'calls addSurvicate with user data when logged in on step changes', () => {
				const loggedInState = {
					currentUser: {
						id: 123,
						user: {
							ID: 123,
							email: 'test@example.com',
							date: '2024-01-15T00:00:00+00:00',
						},
					},
				};

				const TestSideEffect = ( { step }: { step: string } ) => {
					onboarding.useSideEffect( step );
					return null;
				};

				const { rerender } = renderWithProvider(
					<MemoryRouter initialEntries={ [ '/setup/onboarding/domains' ] }>
						<TestSideEffect step={ STEPS.DOMAIN_SEARCH.slug } />
					</MemoryRouter>,
					{ initialState: loggedInState }
				);

				expect( addSurvicate ).toHaveBeenCalledTimes( 1 );
				expect( addSurvicate ).toHaveBeenCalledWith( {
					email: 'test@example.com',
					registrationDate: '2024-01-15T00:00:00+00:00',
					userId: 123,
				} );

				rerender(
					<MemoryRouter initialEntries={ [ '/setup/onboarding/plans' ] }>
						<TestSideEffect step={ STEPS.UNIFIED_PLANS.slug } />
					</MemoryRouter>
				);

				expect( addSurvicate ).toHaveBeenCalledTimes( 2 );
			} );
		} );
	} );
} );
