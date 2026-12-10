/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { loadExperimentAssignment, useExperiment } from 'calypso/lib/explat';
import { AnalyticsProvider } from '../../../../app/analytics';
import {
	loadSiteOverviewUpsells,
	resetSiteOverviewUpsellsForTesting,
} from '../../utils/load-assignments';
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

const recordTracksEvent = vi.fn();

function wrapper( { children }: { children: React.ReactNode } ) {
	return (
		<AnalyticsProvider client={ { recordTracksEvent, recordPageView: vi.fn() } }>
			{ children }
		</AnalyticsProvider>
	);
}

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

function renderUpsells( site: Site = freeSite ) {
	return renderHook( () => useSiteOverviewUpsells( site ), { wrapper } );
}

describe( 'useSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		mockLoadExperimentAssignment.mockReset();
		mockLoadExperimentAssignment.mockImplementation( () => new Promise( () => {} ) );
		recordTracksEvent.mockReset();
		resetSiteOverviewUpsellsForTesting();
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

		const { result } = renderUpsells( paidSite );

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

		const { result } = renderUpsells();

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

		const { result } = renderUpsells();

		expect( result.current.planOffer.isLoading ).toBe( false );
		expect( result.current.upgradeButton.isLoading ).toBe( true );
	} );

	test( 'returns control when the user is not assigned a variation', () => {
		assign( {} );

		const { result } = renderUpsells();

		expect( result.current.planOffer.variation ).toBe( 'control' );
		expect( result.current.upgradeButton.variation ).toBe( 'control' );
	} );

	test( 'stays on control after the loader timed out, even once the assignment arrives', async () => {
		vi.useFakeTimers();
		const load = loadSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );
		await load;
		assign( {
			[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
			[ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button',
		} );

		const { result } = renderUpsells();

		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'control' },
			upgradeButton: { isLoading: false, variation: 'control' },
		} );
	} );

	test( 'caps the wait at two seconds when the loader didn’t settle it, as after a hover preload', async () => {
		vi.useFakeTimers();
		mockUseExperiment.mockReturnValue( [ true, null ] );

		const { result } = renderUpsells();
		expect( result.current.planOffer.isLoading ).toBe( true );

		await act( () => vi.advanceTimersByTimeAsync( 2000 ) );

		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'control' },
			upgradeButton: { isLoading: false, variation: 'control' },
		} );
	} );

	test( 'reports each timed-out experiment to Tracks once', async () => {
		vi.useFakeTimers();
		mockUseExperiment.mockReturnValue( [ true, null ] );

		const { rerender } = renderUpsells();
		await act( () => vi.advanceTimersByTimeAsync( 2000 ) );
		rerender();
		renderUpsells();

		for ( const experimentName of [ PLAN_OFFER_EXPERIMENT, UPGRADE_BUTTON_EXPERIMENT ] ) {
			expect(
				recordTracksEvent.mock.calls.filter(
					( [ name, properties ] ) =>
						name === 'calypso_dashboard_site_overview_upsell_assignment_timeout' &&
						properties.experiment_name === experimentName
				)
			).toHaveLength( 1 );
		}
	} );

	test( 'keeps a variation already shown when a later load would time out', async () => {
		vi.useFakeTimers();
		assign( { [ PLAN_OFFER_EXPERIMENT ]: 'plan_offer' } );
		const { result } = renderUpsells();
		expect( result.current.planOffer.variation ).toBe( 'plan_offer' );

		const load = loadSiteOverviewUpsells( freeSite );
		await act( () => vi.advanceTimersByTimeAsync( 2000 ) );
		await load;

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalledWith( PLAN_OFFER_EXPERIMENT );
		expect( result.current.planOffer ).toEqual( { isLoading: false, variation: 'plan_offer' } );
	} );

	test( 'shows the assigned variation when it arrives within two seconds, as after a hover preload', async () => {
		vi.useFakeTimers();
		mockUseExperiment.mockReturnValue( [ true, null ] );
		const { result, rerender } = renderUpsells();
		expect( result.current.planOffer.isLoading ).toBe( true );

		await act( () => vi.advanceTimersByTimeAsync( 1000 ) );
		assign( {
			[ PLAN_OFFER_EXPERIMENT ]: 'plan_offer',
			[ UPGRADE_BUTTON_EXPERIMENT ]: 'upgrade_button',
		} );
		rerender();
		await act( () => vi.advanceTimersByTimeAsync( 2000 ) );

		expect( result.current ).toEqual( {
			planOffer: { isLoading: false, variation: 'plan_offer' },
			upgradeButton: { isLoading: false, variation: 'upgrade_button' },
		} );
		expect( recordTracksEvent ).not.toHaveBeenCalledWith(
			'calypso_dashboard_site_overview_upsell_assignment_timeout',
			expect.anything()
		);
	} );
} );
