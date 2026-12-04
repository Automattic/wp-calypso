/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import { SITE_OVERVIEW_UPSELLS_EXPERIMENT } from '../../../utils/site-overview-upsells';
import { useSiteOverviewUpsells } from '../use-site-overview-upsells';
import type { Site } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );

const freeSite = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	plan: { product_slug: DotcomPlans.FREE_PLAN, is_free: true },
} as unknown as Site;

function assignment( variationName: string | null ) {
	return {
		experimentName: SITE_OVERVIEW_UPSELLS_EXPERIMENT,
		variationName,
		retrievedTimestamp: Date.now(),
		ttl: 60,
	};
}

describe( 'useSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
	} );

	test( 'keeps a paid site out of the experiment and returns control', () => {
		mockUseExperiment.mockReturnValue( [ false, null ] );
		const paidSite = {
			...freeSite,
			plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
		} as unknown as Site;

		const { result } = renderHook( () => useSiteOverviewUpsells( paidSite ) );

		expect( mockUseExperiment ).toHaveBeenCalledWith( SITE_OVERVIEW_UPSELLS_EXPERIMENT, {
			isEligible: false,
		} );
		expect( result.current ).toEqual( { isLoading: false, variation: 'control' } );
	} );

	test( 'returns the assigned variation for a Free site', () => {
		mockUseExperiment.mockReturnValue( [ false, assignment( 'plan_card' ) ] );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( mockUseExperiment ).toHaveBeenCalledWith( SITE_OVERVIEW_UPSELLS_EXPERIMENT, {
			isEligible: true,
		} );
		expect( result.current ).toEqual( { isLoading: false, variation: 'plan_card' } );
	} );

	test( 'reports loading while a Free site’s assignment loads', () => {
		mockUseExperiment.mockReturnValue( [ true, null ] );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current.isLoading ).toBe( true );
	} );

	test( 'returns control when the user is not assigned a variation', () => {
		mockUseExperiment.mockReturnValue( [ false, assignment( null ) ] );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current ).toEqual( { isLoading: false, variation: 'control' } );
	} );
} );
