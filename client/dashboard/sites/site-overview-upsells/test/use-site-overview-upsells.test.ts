/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { loadExperimentAssignment, useExperiment } from 'calypso/lib/explat';
import {
	loadSiteOverviewUpsells,
	resetSiteOverviewUpsellsTimeoutsForTesting,
} from '../load-site-overview-upsells';
import { useSiteOverviewUpsells } from '../use-site-overview-upsells';
import type { Site } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
	loadExperimentAssignment: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );
const mockLoadExperimentAssignment = vi.mocked( loadExperimentAssignment );

const PLAN_OFFER_EXPERIMENT = 'calypso_site_overview_free_plan_offer_202701_v1';
const UPGRADE_BUTTON_EXPERIMENT = 'calypso_site_overview_free_upgrade_button_202701_v1';

const freeSite = {
	ID: 1,
	slug: 'test-site.wordpress.com',
	plan: { product_slug: DotcomPlans.FREE_PLAN, is_free: true },
} as unknown as Site;

function assign( variations: Record< string, string | null > ) {
	mockUseExperiment.mockImplementation( ( experimentName ) => [
		false,
		{
			experimentName,
			variationName: variations[ experimentName ] ?? null,
			retrievedTimestamp: Date.now(),
			ttl: 60,
		},
	] );
}

describe( 'useSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		mockLoadExperimentAssignment.mockReset();
		resetSiteOverviewUpsellsTimeoutsForTesting();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'keeps a paid site out of both experiments', () => {
		mockUseExperiment.mockReturnValue( [ false, null ] );
		const paidSite = {
			...freeSite,
			plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
		} as unknown as Site;

		const { result } = renderHook( () => useSiteOverviewUpsells( paidSite ) );

		expect( mockUseExperiment ).toHaveBeenCalledWith( PLAN_OFFER_EXPERIMENT, {
			isEligible: false,
		} );
		expect( mockUseExperiment ).toHaveBeenCalledWith( UPGRADE_BUTTON_EXPERIMENT, {
			isEligible: false,
		} );
		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'control' },
			upgradeButton: { isLoading: false, variation: 'control' },
		} );
	} );

	test( 'returns each experiment’s own variation for a Free site', () => {
		assign( {
			[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
			[ UPGRADE_BUTTON_EXPERIMENT ]: 'control',
		} );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'plan_offer' },
			upgradeButton: { isLoading: false, variation: 'control' },
		} );
	} );

	test( 'reports loading for each experiment on its own', () => {
		mockUseExperiment.mockImplementation( ( experimentName ) => [
			experimentName === UPGRADE_BUTTON_EXPERIMENT,
			null,
		] );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current.planOffer.isLoading ).toBe( false );
		expect( result.current.upgradeButton.isLoading ).toBe( true );
	} );

	test( 'returns control when the user is not assigned a variation', () => {
		assign( {} );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current.planOffer.variation ).toBe( 'control' );
		expect( result.current.upgradeButton.variation ).toBe( 'control' );
	} );

	test( 'stays on control after the loader timed out, even once the assignment arrives', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockImplementation( () => new Promise( () => {} ) );
		const load = loadSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );
		await load;
		assign( {
			[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
			[ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button',
		} );

		const { result } = renderHook( () => useSiteOverviewUpsells( freeSite ) );

		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'control' },
			upgradeButton: { isLoading: false, variation: 'control' },
		} );
	} );
} );
