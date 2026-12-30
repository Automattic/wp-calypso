/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { AnalyticsProvider } from '../../../../app/analytics';
import { queryClient } from '../../../../test-utils';
import { ensureSiteOverviewUpsells } from '../../utils/site-overview-upsell-query';
import { useSiteOverviewUpsells } from '../use-site-overview-upsells';
import type { Site } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	loadExperimentAssignment: vi.fn(),
} ) );

const mockLoadExperimentAssignment = vi.mocked( loadExperimentAssignment );

const PLAN_OFFER_EXPERIMENT = 'calypso_site_overview_free_plan_offer_202701_v1';
const UPGRADE_BUTTON_EXPERIMENT = 'calypso_site_overview_free_upgrade_button_202701_v1';

const freeSite = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	plan: { product_slug: DotcomPlans.FREE_PLAN, is_free: true },
} as unknown as Site;

const paidSite = {
	...freeSite,
	plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
} as unknown as Site;

const CONTROL = {
	planOffer: { isLoading: false, variation: 'control' },
	upgradeButton: { isLoading: false, variation: 'control' },
};

const recordTracksEvent = vi.fn();

function wrapper( { children }: { children: React.ReactNode } ) {
	return (
		<QueryClientProvider client={ queryClient }>
			<AnalyticsProvider client={ { recordTracksEvent, recordPageView: vi.fn() } }>
				{ children }
			</AnalyticsProvider>
		</QueryClientProvider>
	);
}

function assign( variations: Record< string, string > ) {
	mockLoadExperimentAssignment.mockImplementation( async ( experimentName ) => ( {
		experimentName,
		variationName: variations[ experimentName ] ?? null,
		retrievedTimestamp: Date.now(),
		ttl: 60,
	} ) );
}

function renderUpsells( site: Site = freeSite ) {
	return renderHook( () => useSiteOverviewUpsells( site ), { wrapper } );
}

describe( 'useSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockLoadExperimentAssignment.mockReset();
		mockLoadExperimentAssignment.mockImplementation( () => new Promise( () => {} ) );
		recordTracksEvent.mockReset();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'keeps a paid site out of both experiments', () => {
		const { result } = renderUpsells( paidSite );

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalled();
		expect( result.current ).toEqual( CONTROL );
	} );

	test( 'keeps a paid site on control after a Free site was assigned a treatment', async () => {
		assign( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
		await ensureSiteOverviewUpsells( freeSite );

		const { result } = renderUpsells( paidSite );

		expect( result.current ).toEqual( CONTROL );
	} );

	test( 'keeps a paid site out of loading while a Free site’s assignments load', () => {
		const { result, rerender } = renderHook( ( { site } ) => useSiteOverviewUpsells( site ), {
			wrapper,
			initialProps: { site: freeSite },
		} );
		expect( result.current.planOffer.isLoading ).toBe( true );

		rerender( { site: paidSite } );

		expect( result.current ).toEqual( CONTROL );
	} );

	test( 'has the variations on the first render once the loader settled them', async () => {
		assign( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
		await ensureSiteOverviewUpsells( freeSite );

		const { result } = renderUpsells();

		expect( result.current ).toEqual( {
			...CONTROL,
			planOffer: { isLoading: false, variation: 'plan_offer' },
		} );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledTimes( 2 );
	} );

	test( 'loads the variations itself when the loader didn’t, as after a hover preload', async () => {
		assign( {
			[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
			[ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button',
		} );

		const { result } = renderUpsells();
		expect( result.current.planOffer.isLoading ).toBe( true );

		await waitFor( () =>
			expect( result.current ).toEqual( {
				planOffer: { isLoading: false, variation: 'plan_offer' },
				upgradeButton: { isLoading: false, variation: 'upgrade_button' },
			} )
		);
		expect( recordTracksEvent ).not.toHaveBeenCalled();
	} );

	test( 'settles on control after two seconds and reports each timed-out experiment', async () => {
		vi.useFakeTimers();

		const { result, rerender } = renderUpsells();
		expect( result.current.planOffer.isLoading ).toBe( true );
		await act( () => vi.advanceTimersByTimeAsync( 2000 ) );
		rerender();

		expect( result.current ).toEqual( CONTROL );
		expect( recordTracksEvent.mock.calls ).toEqual(
			[ PLAN_OFFER_EXPERIMENT, UPGRADE_BUTTON_EXPERIMENT ].map( ( experiment_name ) => [
				'calypso_dashboard_site_overview_upsell_assignment_timeout',
				{ experiment_name },
			] )
		);
	} );
} );
