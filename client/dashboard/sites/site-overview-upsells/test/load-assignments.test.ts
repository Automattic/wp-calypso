import { DotcomPlans } from '@automattic/api-core';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import {
	decideSiteOverviewUpsell,
	getSiteOverviewUpsellDecision,
	loadSiteOverviewUpsells,
	resetSiteOverviewUpsellsForTesting,
	settleSiteOverviewUpsell,
} from '../utils/load-assignments';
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
		resetSiteOverviewUpsellsForTesting();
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

	test( 'records both of a Free site’s variations', async () => {
		mockLoadExperimentAssignment.mockImplementation( async ( name ) =>
			assignment( name, name === PLAN_OFFER_EXPERIMENT ? 'plan_offer' : 'control' )
		);

		await loadSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( PLAN_OFFER_EXPERIMENT );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( UPGRADE_BUTTON_EXPERIMENT );
		expect( getSiteOverviewUpsellDecision( 'planOffer' ) ).toEqual( {
			variation: 'plan_offer',
			timedOut: false,
		} );
		expect( getSiteOverviewUpsellDecision( 'upgradeButton' ) ).toEqual( {
			variation: 'control',
			timedOut: false,
		} );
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
		expect( getSiteOverviewUpsellDecision( 'planOffer' ) ).toEqual( {
			variation: 'control',
			timedOut: true,
		} );
		expect( getSiteOverviewUpsellDecision( 'upgradeButton' ) ).toEqual( {
			variation: 'upgrade_button',
			timedOut: false,
		} );
	} );

	test( 'keeps the first outcome, so a late assignment can’t change the page', async () => {
		vi.useFakeTimers();
		let answer: ( value: ReturnType< typeof assignment > ) => void = () => {};
		mockLoadExperimentAssignment.mockImplementation(
			() => new Promise( ( resolve ) => ( answer = resolve ) )
		);

		const settling = settleSiteOverviewUpsell( 'planOffer' );
		await vi.advanceTimersByTimeAsync( 2000 );
		await settling;
		answer( assignment( PLAN_OFFER_EXPERIMENT, 'plan_offer' ) );
		decideSiteOverviewUpsell( 'planOffer', { variation: 'plan_offer', timedOut: false } );

		expect( getSiteOverviewUpsellDecision( 'planOffer' ) ).toEqual( {
			variation: 'control',
			timedOut: true,
		} );
	} );

	test( 'shares one wait between calls, and doesn’t ask again once decided', async () => {
		mockLoadExperimentAssignment.mockImplementation( async ( name ) =>
			assignment( name, 'control' )
		);

		await Promise.all( [
			settleSiteOverviewUpsell( 'planOffer' ),
			loadSiteOverviewUpsells( freeSite ),
		] );
		await loadSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).toHaveBeenCalledTimes( 2 );
	} );
} );
