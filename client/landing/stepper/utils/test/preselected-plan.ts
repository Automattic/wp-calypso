/**
 * @vitest-environment jsdom
 */
import {
	PLAN_ECOMMERCE,
	PLAN_ECOMMERCE_2_YEARS,
	PLAN_FREE,
	PLAN_HOSTING_TRIAL_MONTHLY,
} from '@automattic/calypso-products';
import { DOMAIN_FLOW, NEW_HOSTED_SITE_FLOW, ONBOARDING_FLOW } from '@automattic/onboarding';
import { WOO_HOSTING_SOLUTIONS_REF } from 'calypso/landing/stepper/constants';
import {
	getPreselectedPlan,
	isPreselectedFreePlan,
	shouldSkipPlansStep,
} from '../preselected-plan';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

const inCart = ( productSlug: string ) =>
	( { product_slug: productSlug } ) as MinimalRequestCartProduct;

describe( 'shouldSkipPlansStep', () => {
	it( 'skips when the query and the cart name the same plan', () => {
		expect(
			shouldSkipPlansStep(
				new URLSearchParams( 'plan=personal-bundle' ),
				inCart( 'personal-bundle' )
			)
		).toBe( true );
	} );

	// A deep link that never ran the seeding still reaches the grid.
	it( 'does not skip on the query alone', () => {
		expect( shouldSkipPlansStep( new URLSearchParams( 'plan=personal-bundle' ), null ) ).toBe(
			false
		);
	} );

	// The cart is persisted, so on its own it is a leftover from an old session.
	it( 'does not skip on the cart alone', () => {
		expect( shouldSkipPlansStep( new URLSearchParams( '' ), inCart( 'personal-bundle' ) ) ).toBe(
			false
		);
	} );

	it( 'skips a plan outside the preselectable list only in new-hosted-site', () => {
		const query = new URLSearchParams( { plan: PLAN_ECOMMERCE_2_YEARS } );
		const cart = inCart( PLAN_ECOMMERCE_2_YEARS );
		expect( shouldSkipPlansStep( query, cart ) ).toBe( false );
		expect( shouldSkipPlansStep( query, cart, NEW_HOSTED_SITE_FLOW ) ).toBe( true );
	} );

	it( 'does not skip an invalid or trial plan in new-hosted-site', () => {
		expect(
			shouldSkipPlansStep(
				new URLSearchParams( 'plan=not-a-plan' ),
				inCart( 'not-a-plan' ),
				NEW_HOSTED_SITE_FLOW
			)
		).toBe( false );
		expect(
			shouldSkipPlansStep(
				new URLSearchParams( { plan: PLAN_HOSTING_TRIAL_MONTHLY } ),
				inCart( PLAN_HOSTING_TRIAL_MONTHLY ),
				NEW_HOSTED_SITE_FLOW
			)
		).toBe( false );
	} );
} );

describe( 'a preselected Free plan', () => {
	const query = new URLSearchParams( { plan: PLAN_FREE } );

	it( 'is accepted by onboarding', () => {
		expect( getPreselectedPlan( query, ONBOARDING_FLOW ) ).toBe( PLAN_FREE );
		expect( isPreselectedFreePlan( query, ONBOARDING_FLOW ) ).toBe( true );
	} );

	it.each( [
		`ref=${ WOO_HOSTING_SOLUTIONS_REF }`,
		'wow_funnel=example',
		'blueprint=example&build_dest=wow',
		'intent=default_hosting',
	] )( 'keeps the paid-only plans step for %s', ( params ) => {
		const paidOnlyQuery = new URLSearchParams( params );
		paidOnlyQuery.set( 'plan', PLAN_FREE );

		expect( isPreselectedFreePlan( paidOnlyQuery, ONBOARDING_FLOW ) ).toBe( false );
		expect( shouldSkipPlansStep( paidOnlyQuery, null, ONBOARDING_FLOW ) ).toBe( false );
	} );

	// Free never enters the cart: any plan there sends site creation to checkout.
	it( 'skips the plans step while the cart holds no plan', () => {
		expect( shouldSkipPlansStep( query, null, ONBOARDING_FLOW ) ).toBe( true );
	} );

	it( 'does not skip when the cart holds a paid plan', () => {
		expect( shouldSkipPlansStep( query, inCart( 'personal-bundle' ), ONBOARDING_FLOW ) ).toBe(
			false
		);
	} );

	// Other flows share the domain step and step counter, so a stray `plan=free_plan` must not
	// change their steps.
	it( 'is ignored outside onboarding', () => {
		expect( getPreselectedPlan( query ) ).toBeNull();
		for ( const flow of [ NEW_HOSTED_SITE_FLOW, DOMAIN_FLOW, undefined ] ) {
			expect( isPreselectedFreePlan( query, flow ) ).toBe( false );
			expect( shouldSkipPlansStep( query, null, flow ) ).toBe( false );
		}
	} );

	it( 'is not reported for a paid plan', () => {
		expect(
			isPreselectedFreePlan( new URLSearchParams( 'plan=personal-bundle' ), ONBOARDING_FLOW )
		).toBe( false );
	} );
} );

describe( 'getPreselectedPlan for a WooCommerce Playground store', () => {
	it( 'is Commerce, which the import needs', () => {
		expect( getPreselectedPlan( new URLSearchParams( 'intent=woocommerce&playground=abc' ) ) ).toBe(
			PLAN_ECOMMERCE
		);
	} );

	it( 'ignores a plan named in the URL', () => {
		expect(
			getPreselectedPlan(
				new URLSearchParams( 'intent=woocommerce&playground=abc&plan=personal-bundle' )
			)
		).toBe( PLAN_ECOMMERCE );
	} );

	it( 'needs both the WooCommerce intent and a Playground', () => {
		expect( getPreselectedPlan( new URLSearchParams( 'intent=woocommerce' ) ) ).toBeNull();
		expect( getPreselectedPlan( new URLSearchParams( 'playground=abc' ) ) ).toBeNull();
	} );

	it( 'skips the plans step once Commerce is in the cart', () => {
		const query = new URLSearchParams( 'intent=woocommerce&playground=abc' );

		expect( shouldSkipPlansStep( query, inCart( PLAN_ECOMMERCE ) ) ).toBe( true );
		expect( shouldSkipPlansStep( query, null ) ).toBe( false );
	} );
} );
