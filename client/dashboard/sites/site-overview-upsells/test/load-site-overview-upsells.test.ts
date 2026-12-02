import { DotcomPlans } from '@automattic/api-core';
import { queryClient } from '@automattic/api-queries';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { SITE_OVERVIEW_UPSELLS_EXPERIMENT } from '../../../utils/site-overview-upsells';
import { loadSiteOverviewUpsells } from '../load-site-overview-upsells';
import type { Site } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	loadExperimentAssignment: vi.fn(),
} ) );

const mockLoadExperimentAssignment = vi.mocked( loadExperimentAssignment );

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

describe( 'loadSiteOverviewUpsells', () => {
	let ensureQueryData: ReturnType< typeof vi.spyOn >;

	beforeEach( () => {
		mockLoadExperimentAssignment.mockReset();
		ensureQueryData = vi.spyOn( queryClient, 'ensureQueryData' ).mockResolvedValue( [] );
	} );

	afterEach( () => {
		ensureQueryData.mockRestore();
		vi.useRealTimers();
	} );

	test( 'leaves a paid site out of the experiment', async () => {
		await loadSiteOverviewUpsells( {
			...freeSite,
			plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
		} as unknown as Site );

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalled();
		expect( ensureQueryData ).not.toHaveBeenCalled();
	} );

	test( 'loads a Free site’s assignment without loading domains outside domain_card', async () => {
		mockLoadExperimentAssignment.mockResolvedValue( assignment( 'plan_card' ) );

		await loadSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( SITE_OVERVIEW_UPSELLS_EXPERIMENT );
		expect( ensureQueryData ).not.toHaveBeenCalled();
	} );

	test( 'loads the user’s domains in domain_card', async () => {
		mockLoadExperimentAssignment.mockResolvedValue( assignment( 'domain_card' ) );

		await loadSiteOverviewUpsells( freeSite );

		expect( ensureQueryData ).toHaveBeenCalledWith(
			expect.objectContaining( { queryKey: [ 'domains', 'all' ] } )
		);
	} );

	test( 'stops waiting for a slow assignment after two seconds', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockReturnValue( new Promise( () => {} ) );

		const load = loadSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );

		await expect( load ).resolves.toBeUndefined();
		expect( ensureQueryData ).not.toHaveBeenCalled();
	} );
} );
