import config from '@automattic/calypso-config';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { type MockedFunction, vi } from 'vitest';
import {
	canPreviewGiftsAndRenewals,
	getCheckoutRedesignClassName,
	getCheckoutRedesignIdeas,
	getRequestedCheckoutRedesignVariant,
	isEligibleForCheckoutRedesign,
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
	isStepContainerV2: false,
};

describe( 'getRequestedCheckoutRedesignVariant', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'previews nothing when the flag is off, whatever the query asks for', () => {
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
} );

describe( 'isEligibleForCheckoutRedesign', () => {
	it( 'is eligible for a WordPress.com checkout in the classic layout', () => {
		expect( isEligibleForCheckoutRedesign( eligibleArgs ) ).toBe( true );
		expect(
			isEligibleForCheckoutRedesign( { ...eligibleArgs, sitelessCheckoutType: 'domainonly' } )
		).toBe( true );
	} );

	it( 'leaves other brands and layouts on control', () => {
		expect( isEligibleForCheckoutRedesign( { ...eligibleArgs, isStepContainerV2: true } ) ).toBe(
			false
		);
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

	it( 'covers the logged-out plan checkout in a preview only', () => {
		const unified = { ...eligibleArgs, sitelessCheckoutType: 'unified' as const };
		expect( isEligibleForCheckoutRedesign( unified ) ).toBe( false );
		expect( isEligibleForCheckoutRedesign( { ...unified, isPreview: true } ) ).toBe( true );
		expect(
			isEligibleForCheckoutRedesign( {
				...eligibleArgs,
				sitelessCheckoutType: 'akismet',
				isPreview: true,
			} )
		).toBe( false );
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
		} );
	} );
} );

describe( 'canPreviewGiftsAndRenewals', () => {
	it( 'needs the QA flag, the QA query and a preview arm together', () => {
		mockIsEnabled.mockReturnValue( true );
		expect( canPreviewGiftsAndRenewals( '?checkout_redesign=v1&checkout_redesign_qa=1' ) ).toBe(
			true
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
