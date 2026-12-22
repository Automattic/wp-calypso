/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { clearSignupPlanRecorded } from 'calypso/signup/storageUtils';
import { useRecordPreselectedPlan } from '../use-record-preselected-plan';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

const createSite = ( {
	flow = 'onboarding',
	search,
	cartPlan,
	previousStep = 'domains',
}: {
	flow?: string;
	search: string;
	cartPlan?: string;
	previousStep?: string;
} ) =>
	renderHook(
		() =>
			useRecordPreselectedPlan( flow, cartPlan ? { product_slug: cartPlan } : null, previousStep ),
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
		createSite( { ...visit, previousStep: 'error' } );
		expect( recorded() ).toHaveLength( 1 );

		clearSignupPlanRecorded();
		createSite( visit );
		expect( recorded() ).toHaveLength( 2 );
	} );

	it( 'leaves a plan picked on the plans step to that step, even after a retry', () => {
		const visit = { search: 'plan=free_plan', cartPlan: 'personal-bundle' };
		createSite( { ...visit, previousStep: 'plans' } );
		createSite( { ...visit, previousStep: 'error' } );

		expect( recorded() ).toEqual( [] );
	} );

	it.each( [ '', 'plan=business-bundle' ] )(
		'records nothing when the link (%s) does not name the plan being bought',
		( search ) => {
			createSite( { search, cartPlan: 'personal-bundle' } );

			expect( recorded() ).toEqual( [] );
		}
	);
} );
