/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { clearSignupPlanRecorded, setSignupPlanRecorded } from 'calypso/signup/storageUtils';
import { useRecordPreselectedPlan } from '../use-record-preselected-plan';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

const createSite = ( {
	flow = 'onboarding',
	search,
	cartPlan,
}: {
	flow?: string;
	search: string;
	cartPlan?: string;
} ) =>
	renderHook(
		() => useRecordPreselectedPlan( flow, cartPlan ? { product_slug: cartPlan } : null ),
		{
			wrapper: ( { children } ) => (
				<MemoryRouter initialEntries={ [ `/${ flow }/create-site?${ search }` ] }>
					{ children }
				</MemoryRouter>
			),
		}
	);

const recorded = () => vi.mocked( recordTracksEvent ).mock.calls;

describe( 'useRecordPreselectedPlan', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	it.each( [
		[ 'onboarding', 'business-bundle-2y' ],
		[ 'onboarding', 'ecommerce-bundle-3y' ],
		[ 'new-hosted-site', 'ecommerce-bundle-2y' ],
		[ 'direct-to-cart', 'value_bundle' ],
		[ 'a-flow-added-later', 'personal-bundle' ],
	] )( 'records the paid plan a %s link names (%s)', ( flow, plan ) => {
		createSite( { flow, search: `plan=${ plan }`, cartPlan: plan } );

		expect( recorded() ).toEqual( [
			[ 'calypso_signup_plan_select', { product_slug: plan, from_section: 'preselected' } ],
		] );
	} );

	it( 'records a preselected Free plan', () => {
		createSite( { search: 'plan=free_plan' } );

		expect( recorded() ).toEqual( [
			[ 'calypso_signup_free_plan_select', { from_section: 'preselected', flow: 'onboarding' } ],
		] );
	} );

	// The "Paid plan required" popup swaps the plan in the cart, not in the URL.
	it( 'records only the paid plan when the visitor moves off Free', () => {
		createSite( { search: 'plan=free_plan', cartPlan: 'personal-bundle' } );

		expect( recorded() ).toEqual( [
			[
				'calypso_signup_plan_select',
				{ product_slug: 'personal-bundle', from_section: 'preselected' },
			],
		] );
	} );

	it( 'records once per signup, and again for a new one', () => {
		const visit = { search: 'plan=personal-bundle', cartPlan: 'personal-bundle' };
		createSite( visit );
		createSite( visit );
		expect( recorded() ).toHaveLength( 1 );

		clearSignupPlanRecorded( 'onboarding' );
		createSite( visit );
		expect( recorded() ).toHaveLength( 2 );
	} );

	it( 'leaves a plan the plans step recorded to that step', () => {
		setSignupPlanRecorded( 'onboarding' );
		createSite( { search: 'plan=free_plan', cartPlan: 'personal-bundle' } );

		expect( recorded() ).toEqual( [] );
	} );

	it( 'is not silenced by a signup in another flow', () => {
		createSite( { flow: 'onboarding', search: 'plan=free_plan' } );
		createSite( {
			flow: 'new-hosted-site',
			search: 'plan=business-bundle',
			cartPlan: 'business-bundle',
		} );

		expect( recorded() ).toHaveLength( 2 );
	} );

	it.each( [ '', 'plan=business-bundle' ] )(
		'records nothing when the link (%s) does not name the plan being bought',
		( search ) => {
			createSite( { search, cartPlan: 'personal-bundle' } );

			expect( recorded() ).toEqual( [] );
		}
	);
} );
