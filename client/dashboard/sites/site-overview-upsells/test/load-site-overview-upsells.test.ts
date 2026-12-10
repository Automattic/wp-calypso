import { DotcomPlans } from '@automattic/api-core';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import {
	hasSiteOverviewUpsellTimedOut,
	loadSiteOverviewUpsells,
	resetSiteOverviewUpsellsTimeoutsForTesting,
} from '../load-site-overview-upsells';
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

function assignment( experimentName: string, variationName: string | null ) {
	return { experimentName, variationName, retrievedTimestamp: Date.now(), ttl: 60 };
}

describe( 'loadSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockLoadExperimentAssignment.mockReset();
		resetSiteOverviewUpsellsTimeoutsForTesting();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'leaves a paid site out of both experiments', async () => {
		await loadSiteOverviewUpsells( {
			...freeSite,
			plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
		} as unknown as Site );

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalled();
	} );

	test( 'loads both of a Free site’s assignments', async () => {
		mockLoadExperimentAssignment.mockImplementation( async ( name ) =>
			assignment( name, 'control' )
		);

		await loadSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( PLAN_OFFER_EXPERIMENT );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( UPGRADE_BUTTON_EXPERIMENT );
		expect( hasSiteOverviewUpsellTimedOut( 'planOffer' ) ).toBe( false );
		expect( hasSiteOverviewUpsellTimedOut( 'upgradeButton' ) ).toBe( false );
	} );

	test( 'stops waiting after two seconds and keeps only the slow experiment on control', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockImplementation( ( name ) =>
			name === PLAN_OFFER_EXPERIMENT
				? new Promise( () => {} )
				: Promise.resolve( assignment( name, 'upgrade_button' ) )
		);

		const load = loadSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );

		await expect( load ).resolves.toBeUndefined();
		expect( hasSiteOverviewUpsellTimedOut( 'planOffer' ) ).toBe( true );
		expect( hasSiteOverviewUpsellTimedOut( 'upgradeButton' ) ).toBe( false );
	} );

	test( 'doesn’t ask again for an experiment that already timed out', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockImplementation( () => new Promise( () => {} ) );
		const first = loadSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );
		await first;
		mockLoadExperimentAssignment.mockClear();

		await loadSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalled();
	} );
} );
