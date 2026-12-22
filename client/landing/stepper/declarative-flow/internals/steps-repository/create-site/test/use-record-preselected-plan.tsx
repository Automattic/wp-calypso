/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useRecordPreselectedPlan } from '../use-record-preselected-plan';

vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );

const createSite = ( linkPlan: string, cartPlan?: string ) =>
	renderHook(
		() => useRecordPreselectedPlan( 'onboarding', cartPlan ? { product_slug: cartPlan } : null ),
		{
			wrapper: ( { children } ) => (
				<MemoryRouter initialEntries={ [ `/onboarding/create-site?plan=${ linkPlan }` ] }>
					{ children }
				</MemoryRouter>
			),
		}
	);

const paid = [
	'calypso_signup_plan_select',
	{ product_slug: 'personal-bundle', from_section: 'preselected' },
];
const free = [
	'calypso_signup_free_plan_select',
	{ from_section: 'preselected', flow: 'onboarding' },
];

describe( 'useRecordPreselectedPlan', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		sessionStorage.clear();
	} );

	it.each( [
		[ 'a paid plan', 'personal-bundle', 'personal-bundle', paid ],
		[ 'Free', 'free_plan', undefined, free ],
		[ 'only the paid plan after moving off Free', 'free_plan', 'personal-bundle', paid ],
	] )( 'records %s once, even after a retry', ( _, linkPlan, cartPlan, event ) => {
		createSite( linkPlan, cartPlan );
		createSite( linkPlan, cartPlan );

		expect( vi.mocked( recordTracksEvent ).mock.calls ).toEqual( [ event ] );
	} );
} );
