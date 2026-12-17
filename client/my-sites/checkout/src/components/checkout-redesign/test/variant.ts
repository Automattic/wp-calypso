import config from '@automattic/calypso-config';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { type MockedFunction, vi } from 'vitest';
import {
	canPreviewGiftsAndRenewals,
	getCheckoutRedesignClassName,
	getCheckoutRedesignIdeas,
	getRequestedCheckoutRedesignVariant,
	isEligibleForCheckoutRedesign,
	isRequestedDomainSignup,
	getRequestedSignupPlan,
	toCheckoutRedesignVariant,
} from '../variant';

vi.mock( '@automattic/calypso-config', () => ( {
	default: Object.assign(
		vi.fn( () => 'development' ),
		{ isEnabled: vi.fn() }
	),
} ) );

const mockIsEnabled = config.isEnabled as MockedFunction< typeof config.isEnabled >;
const mockConfig = config as unknown as MockedFunction< ( key: string ) => string >;

const eligibleArgs = {
	responseCart: getEmptyResponseCart(),
	isJetpackNotAtomic: false,
	isGravatarDomain: false,
};

describe( 'getRequestedCheckoutRedesignVariant', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'requires the redesign flag for experiment previews', () => {
		mockIsEnabled.mockReturnValue( false );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=v2' ) ).toBeNull();
	} );

	it( 'maps v1, v2 and control to their arms when the flag is on', () => {
		mockIsEnabled.mockReturnValue( true );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=v1' ) ).toBe(
			'faster_to_pay'
		);
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=v2' ) ).toBe(
			'price_clarity'
		);
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=control' ) ).toBe( 'control' );
	} );

	it( 'previews signup by its own flag, whatever the redesign flag says', () => {
		mockIsEnabled.mockImplementation( ( flag ) => flag === 'checkout/single-page-signup' );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=signup' ) ).toBe(
			'single_page_signup'
		);
		mockIsEnabled.mockImplementation( ( flag ) => flag !== 'checkout/single-page-signup' );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=signup' ) ).toBeNull();
	} );

	it( 'rejects ambiguous signup previews', () => {
		mockIsEnabled.mockReturnValue( true );
		expect(
			getRequestedCheckoutRedesignVariant( '?checkout_redesign=signup&checkout_redesign=v1' )
		).toBeNull();
	} );

	it( 'previews nothing for a missing or unknown arm', () => {
		mockIsEnabled.mockReturnValue( true );
		expect( getRequestedCheckoutRedesignVariant( '' ) ).toBeNull();
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=v3' ) ).toBeNull();
	} );

	it( 'never previews in production, where only ExPlat picks the arm', () => {
		mockIsEnabled.mockReturnValue( true );
		mockConfig.mockReturnValueOnce( 'production' );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=v1' ) ).toBeNull();
	} );
} );

describe( 'toCheckoutRedesignVariant', () => {
	it( 'maps ExPlat’s variations to the arms, and anything else to control', () => {
		expect( toCheckoutRedesignVariant( 'faster_to_pay' ) ).toBe( 'faster_to_pay' );
		expect( toCheckoutRedesignVariant( 'price_clarity' ) ).toBe( 'price_clarity' );
		expect( toCheckoutRedesignVariant( 'control' ) ).toBe( 'control' );
		expect( toCheckoutRedesignVariant( 'treatment' ) ).toBe( 'control' );
		expect( toCheckoutRedesignVariant( null ) ).toBe( 'control' );
		expect( toCheckoutRedesignVariant( undefined ) ).toBe( 'control' );
	} );

	it( 'never assigns single-page signup, which isn’t in the experiment', () => {
		expect( toCheckoutRedesignVariant( 'single_page_signup' ) ).toBe( 'control' );
	} );
} );

describe( 'getRequestedSignupPlan', () => {
	const request = {
		preview: { variant: 'single_page_signup', includeGiftsAndRenewals: false },
		cartKey: 'no-user',
		sitelessCheckoutType: 'unified',
		productAlias: 'premium',
		isJetpackNotAtomic: false,
		isWooMobileApp: false,
		isGravatarDomain: false,
	} as const;

	beforeEach( () => {
		mockIsEnabled.mockReturnValue( true );
	} );

	it( 'has no plan while the signup flag is off', () => {
		mockIsEnabled.mockReturnValue( false );
		expect( getRequestedSignupPlan( request ) ).toBeUndefined();
	} );
	it.each( [ 'personal', 'premium-2y', 'business-bundle-3y', 'ecommerce-monthly' ] )(
		'accepts a direct signed-out purchase of %s',
		( productAlias ) => {
			expect( getRequestedSignupPlan( { ...request, productAlias } ) ).toBeDefined();
		}
	);
	it( 'accepts a signed-in purchase', () => {
		expect( getRequestedSignupPlan( { ...request, cartKey: 'no-site' } ) ).toBeDefined();
	} );
	it( 'accepts a plan for a site the buyer has', () => {
		expect(
			getRequestedSignupPlan( { ...request, cartKey: 123, sitelessCheckoutType: undefined } )
		).toBeDefined();
	} );
	it.each( [
		{ preview: null },
		{ preview: { variant: 'faster_to_pay', includeGiftsAndRenewals: false } as const },
		{ sitelessCheckoutType: 'jetpack' as const },
		{ cartKey: 'no-site' as const },
		{ purchaseId: 123 },
		{ isGiftPurchase: true },
		{ isWooMobileApp: true },
		{ isGravatarDomain: true },
		{ isJetpackNotAtomic: true },
		{ isStepContainerV2: true },
		{ signupFlowName: 'copy-site' },
		{ signupFlowName: 'onboarding-pm' },
		{ productAlias: undefined },
		{ productAlias: 'business,wordpress_seo_premium_monthly' },
	] )( 'leaves a site’s cart request alone for %o', ( overrides ) => {
		expect(
			getRequestedSignupPlan( {
				...request,
				cartKey: 123,
				sitelessCheckoutType: undefined,
				...overrides,
			} )
		).toBeUndefined();
	} );
	it.each( [
		{ preview: null },
		{ cartKey: 123 },
		{ sitelessCheckoutType: 'domainonly' as const },
		{ purchaseId: 123 },
		{ isGiftPurchase: true },
		{ isWooMobileApp: true },
		{ isGravatarDomain: true },
		{ isJetpackNotAtomic: true },
		{ signupFlowName: 'site-migration' },
		{ signupFlowName: 'onboarding-unified' },
		{ signupFlowName: 'copy-site' },
		{ productAlias: undefined },
		{ productAlias: 'personal,theme:ovation' },
		{ productAlias: 'jetpack_personal' },
	] )( 'leaves the original cart request alone for %o', ( overrides ) => {
		expect( getRequestedSignupPlan( { ...request, ...overrides } ) ).toBeUndefined();
	} );
} );

describe( 'isEligibleForCheckoutRedesign', () => {
	it( 'is eligible for a WordPress.com checkout in the classic layout', () => {
		expect( isEligibleForCheckoutRedesign( eligibleArgs ) ).toBe( true );
		expect(
			isEligibleForCheckoutRedesign( { ...eligibleArgs, sitelessCheckoutType: 'domainonly' } )
		).toBe( true );
	} );

	it( 'leaves other brands on control', () => {
		expect( isEligibleForCheckoutRedesign( { ...eligibleArgs, isJetpackNotAtomic: true } ) ).toBe(
			false
		);
		expect( isEligibleForCheckoutRedesign( { ...eligibleArgs, isGravatarDomain: true } ) ).toBe(
			false
		);
		expect( isEligibleForCheckoutRedesign( { ...eligibleArgs, isWooMobileApp: true } ) ).toBe(
			false
		);
		expect(
			isEligibleForCheckoutRedesign( { ...eligibleArgs, signupFlowName: 'copy-site' } )
		).toBe( false );
		expect(
			isEligibleForCheckoutRedesign( { ...eligibleArgs, signupFlowName: 'onboarding-pm' } )
		).toBe( false );
		expect(
			isEligibleForCheckoutRedesign( { ...eligibleArgs, sitelessCheckoutType: 'akismet' } )
		).toBe( false );
	} );

	it( 'leaves the logged-out plan checkout on control for the experiment’s arms, previews included', () => {
		const unified = { ...eligibleArgs, sitelessCheckoutType: 'unified' as const };
		expect( isEligibleForCheckoutRedesign( unified ) ).toBe( false );
		for ( const previewVariant of [ 'faster_to_pay', 'price_clarity' ] as const ) {
			expect( isEligibleForCheckoutRedesign( { ...unified, previewVariant } ) ).toBe( false );
		}
	} );

	it( 'covers the plan checkout without a site, and nothing else, for single-page signup', () => {
		const plan = { ...getEmptyResponseCartProduct(), product_slug: 'personal-bundle' };
		const signup = {
			...eligibleArgs,
			responseCart: { ...getEmptyResponseCart(), products: [ plan ] },
			previewVariant: 'single_page_signup' as const,
		};
		expect( isEligibleForCheckoutRedesign( { ...signup, sitelessCheckoutType: 'unified' } ) ).toBe(
			true
		);
		expect(
			isEligibleForCheckoutRedesign( {
				...signup,
				sitelessCheckoutType: 'unified',
				signupFlowName: 'onboarding-unified',
			} )
		).toBe( false );
		expect( isEligibleForCheckoutRedesign( signup ) ).toBe( false );
		for ( const sitelessCheckoutType of [ 'domainonly', 'akismet' ] as const ) {
			expect( isEligibleForCheckoutRedesign( { ...signup, sitelessCheckoutType } ) ).toBe( false );
		}
	} );

	describe( 'a site’s cart', () => {
		const product = ( product_slug: string, changes = {} ) => ( {
			...getEmptyResponseCartProduct(),
			product_slug,
			...changes,
		} );
		const plan = product( 'value_bundle' );
		const siteCart = {
			...eligibleArgs,
			cartKey: 123,
			responseCart: { ...getEmptyResponseCart(), products: [ plan ] },
		};
		const signup = { ...siteCart, previewVariant: 'single_page_signup' as const };
		const withProducts = ( products: ( typeof plan )[] ) => ( {
			...signup,
			responseCart: { ...getEmptyResponseCart(), products },
		} );

		it( 'gets single-page signup for a plan, with or without new domains', () => {
			const domain = product( 'dotblog_domain', { is_domain_registration: true } );
			expect( isEligibleForCheckoutRedesign( signup ) ).toBe( true );
			expect( isEligibleForCheckoutRedesign( withProducts( [ plan, domain ] ) ) ).toBe( true );
		} );

		it( 'stays on control for everything single-page signup leaves out', () => {
			for ( const changes of [
				{ isJetpackNotAtomic: true },
				{ isGravatarDomain: true },
				{ isWooMobileApp: true },
				{ signupFlowName: 'copy-site' },
				{ signupFlowName: 'onboarding-pm' },
				{ sitelessCheckoutType: 'akismet' as const },
			] ) {
				expect( isEligibleForCheckoutRedesign( { ...signup, ...changes } ) ).toBe( false );
			}
			const member = ( meta: string ) =>
				product( 'domain_reg', { meta, extra: { domain_bundle_group_id: 'bundle-1' } } );
			for ( const products of [
				[],
				[ product( 'value_bundle', { is_renewal: true } ) ],
				[ product( 'value_bundle', { is_gift_purchase: true } ) ],
				[ plan, product( 'wordpress_com_1gb_space_addon_yearly' ) ],
				[ plan, member( 'example.com' ), member( 'example.net' ) ],
			] ) {
				expect( isEligibleForCheckoutRedesign( withProducts( products ) ) ).toBe( false );
			}
		} );

		it( 'is as eligible as before for the experiment, whose rules don’t look at the cart key', () => {
			for ( const previewVariant of [ null, 'faster_to_pay', 'price_clarity' ] as const ) {
				expect( isEligibleForCheckoutRedesign( { ...siteCart, previewVariant } ) ).toBe( true );
				expect(
					isEligibleForCheckoutRedesign( {
						...siteCart,
						responseCart: {
							...getEmptyResponseCart(),
							products: [ plan, product( 'premium_theme' ) ],
						},
						previewVariant,
					} )
				).toBe( true );
			}
		} );
	} );

	it( 'requires one new plan even with gift and renewal QA enabled', () => {
		const plan = { ...getEmptyResponseCartProduct(), product_slug: 'personal-bundle' };
		const domain = {
			...getEmptyResponseCartProduct(),
			product_slug: 'domain_reg',
			is_domain_registration: true,
		};
		const eligible = ( products: ( typeof plan )[], gift = false ) =>
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				previewVariant: 'single_page_signup',
				sitelessCheckoutType: 'unified',
				includeGiftsAndRenewals: true,
				responseCart: { ...getEmptyResponseCart(), products, is_gift_purchase: gift },
			} );
		expect( eligible( [ plan, domain ] ) ).toBe( true );
		expect( eligible( [ plan ], true ) ).toBe( false );
		expect( eligible( [ { ...plan, is_renewal: true } ] ) ).toBe( false );
		expect( eligible( [ plan, plan ] ) ).toBe( false );
		expect( eligible( [ domain ] ) ).toBe( false );
		expect( eligible( [ plan, { ...plan, product_slug: 'premium_theme' } ] ) ).toBe( false );
	} );
	it( 'leaves carts that today’s checkout shows as one line on control', () => {
		const member = ( meta: string ) => ( {
			...getEmptyResponseCartProduct(),
			meta,
			uuid: meta,
			product_slug: 'domain_reg',
			extra: { domain_bundle_group_id: 'bundle-1' },
		} );
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				responseCart: {
					...getEmptyResponseCart(),
					products: [ member( 'example.com' ), member( 'example.net' ) ],
				},
			} )
		).toBe( false );
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				responseCart: { ...getEmptyResponseCart(), products: [ member( 'example.com' ) ] },
			} )
		).toBe( true );
	} );

	it( 'leaves gifts and renewals on control', () => {
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				responseCart: { ...getEmptyResponseCart(), is_gift_purchase: true },
			} )
		).toBe( false );
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				responseCart: {
					...getEmptyResponseCart(),
					products: [ { ...getEmptyResponseCartProduct(), is_renewal: true } ],
				},
			} )
		).toBe( false );
	} );
} );

describe( 'getCheckoutRedesignClassName', () => {
	it( 'adds no class for control', () => {
		expect( getCheckoutRedesignClassName( 'control' ) ).toBeUndefined();
	} );

	it( 'scopes each arm', () => {
		expect( getCheckoutRedesignClassName( 'faster_to_pay' ) ).toBe(
			'checkout-redesign is-faster-to-pay'
		);
		expect( getCheckoutRedesignClassName( 'price_clarity' ) ).toBe(
			'checkout-redesign is-price-clarity'
		);
	} );

	it( 'gives single-page signup Variant 1’s styles and a class of its own', () => {
		expect( getCheckoutRedesignClassName( 'single_page_signup' ) ).toBe(
			'checkout-redesign is-faster-to-pay is-single-page-signup'
		);
	} );

	it( 'scopes domain signup inside the single-page signup styles', () => {
		expect( getCheckoutRedesignClassName( 'single_page_signup_domains' ) ).toBe(
			'checkout-redesign is-faster-to-pay is-single-page-signup is-domain-signup'
		);
	} );
} );

describe( 'getCheckoutRedesignIdeas', () => {
	it( 'changes nothing for control', () => {
		expect( Object.values( getCheckoutRedesignIdeas( 'control' ) ) ).not.toContain( true );
	} );

	it( 'sets Variant 1, Faster to pay, as designed', () => {
		expect( getCheckoutRedesignIdeas( 'faster_to_pay' ) ).toEqual( {
			isOnePage: true,
			shouldHideCardholderName: true,
			hasPaymentErrorRecovery: true,
			hasCartCards: true,
			hasPaymentTabs: true,
			hasPayInForm: true,
			hasCouponInSummary: true,
			hasTotalOnPay: true,
			hasRedesignCopy: true,
			hasPinnedTotals: true,
			hasPhoneSummaryCard: true,
			hasDomainSearchSheet: true,
			hasPaymentList: true,
			hasStepScreens: false,
			hasSummaryRows: false,
			isSignup: false,
			isDomainSignup: false,
		} );
	} );

	it( 'sets Variant 2, Price clarity, as designed: Variant 1’s cards and payment, one step at a time', () => {
		expect( getCheckoutRedesignIdeas( 'price_clarity' ) ).toEqual( {
			isOnePage: false,
			shouldHideCardholderName: true,
			hasPaymentErrorRecovery: true,
			hasCartCards: true,
			hasPaymentTabs: true,
			hasPayInForm: false,
			hasCouponInSummary: true,
			hasTotalOnPay: true,
			hasRedesignCopy: true,
			hasPinnedTotals: false,
			hasPhoneSummaryCard: false,
			hasDomainSearchSheet: true,
			hasPaymentList: true,
			hasStepScreens: true,
			hasSummaryRows: true,
			isSignup: false,
			isDomainSignup: false,
		} );
	} );

	it( 'sets single-page signup as Variant 1 with the cart above the form', () => {
		expect( getCheckoutRedesignIdeas( 'single_page_signup' ) ).toEqual( {
			...getCheckoutRedesignIdeas( 'faster_to_pay' ),
			hasSummaryRows: true,
			hasPinnedTotals: false,
			isSignup: true,
		} );
	} );

	it( 'enables domain behavior only for domain signup', () => {
		expect( getCheckoutRedesignIdeas( 'single_page_signup_domains' ) ).toEqual( {
			...getCheckoutRedesignIdeas( 'single_page_signup' ),
			isDomainSignup: true,
		} );
		expect( toCheckoutRedesignVariant( 'single_page_signup_domains' ) ).toBe( 'control' );
	} );
} );

describe( 'canPreviewGiftsAndRenewals', () => {
	it( 'needs the QA flag, the QA query and a preview arm together', () => {
		mockIsEnabled.mockReturnValue( true );
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign=v1&checkout_redesign_qa=1' ) ).toBe(
			true
		);
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign=signup&checkout_redesign_qa=1' ) ).toBe(
			false
		);
		// Without an arm, ExPlat would be asked: a QA session must never count.
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign_qa=1' ) ).toBe( false );
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign=v1' ) ).toBe( false );
		mockIsEnabled.mockReturnValue( false );
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign=v1&checkout_redesign_qa=1' ) ).toBe(
			false
		);
	} );

	it( 'lifts only the gift and renewal rule', () => {
		const giftCart = { ...getEmptyResponseCart(), is_gift_purchase: true };
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				responseCart: giftCart,
				includeGiftsAndRenewals: true,
			} )
		).toBe( true );
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				sitelessCheckoutType: 'akismet',
				includeGiftsAndRenewals: true,
			} )
		).toBe( false );
	} );
} );

describe( 'domain signup', () => {
	beforeEach( () => mockIsEnabled.mockReturnValue( true ) );
	it( 'needs its own flag and a domain-only request', () => {
		mockIsEnabled.mockImplementation( ( flag ) => flag === 'checkout/single-page-signup-domains' );
		expect(
			getRequestedCheckoutRedesignVariant( '?isDomainOnly=1&checkout_redesign=signup' )
		).toBe( 'single_page_signup_domains' );
		expect( getRequestedCheckoutRedesignVariant( '?checkout_redesign=signup' ) ).toBeNull();
		mockIsEnabled.mockReturnValue( false );
		expect(
			getRequestedCheckoutRedesignVariant( '?isDomainOnly=1&checkout_redesign=signup' )
		).toBeNull();
	} );
	it( 'prepares no-site domains without accepting another host or product URL', () => {
		const request = {
			preview: { variant: 'single_page_signup_domains' as const, includeGiftsAndRenewals: false },
			cartKey: 'no-user' as const,
			sitelessCheckoutType: 'domainonly' as const,
			isJetpackNotAtomic: false,
			isGravatarDomain: false,
			isWooMobileApp: false,
		};
		expect( isRequestedDomainSignup( request ) ).toBe( true );
		expect(
			isRequestedDomainSignup( { ...request, cartKey: 'no-site', signupFlowName: 'domain' } )
		).toBe( true );
		expect( isRequestedDomainSignup( { ...request, cartKey: 123 } ) ).toBe( false );
		expect( isRequestedDomainSignup( { ...request, productAlias: 'business' } ) ).toBe( false );
		expect( isRequestedDomainSignup( { ...request, isGravatarDomain: true } ) ).toBe( false );
		mockIsEnabled.mockReturnValue( false );
		expect( isRequestedDomainSignup( request ) ).toBe( false );
	} );
	it( 'accepts multiple new registrations, including premium, and leaves experiment eligibility alone', () => {
		const product = {
			...getEmptyResponseCartProduct(),
			product_slug: 'dotblog_domain',
			is_domain_registration: true,
			meta: 'example.blog',
			extra: { premium: true },
		};
		const args = {
			...eligibleArgs,
			previewVariant: 'single_page_signup_domains' as const,
			sitelessCheckoutType: 'domainonly' as const,
			responseCart: {
				...getEmptyResponseCart(),
				products: [ product, { ...product, meta: 'another.blog' } ],
			},
		};
		expect( isEligibleForCheckoutRedesign( args ) ).toBe( true );
		expect(
			isEligibleForCheckoutRedesign( {
				...args,
				responseCart: { ...args.responseCart, products: [ { ...product, volume: 100 } ] },
			} )
		).toBe( false );
		expect( isEligibleForCheckoutRedesign( { ...args, previewVariant: 'faster_to_pay' } ) ).toBe(
			true
		);
	} );
} );
