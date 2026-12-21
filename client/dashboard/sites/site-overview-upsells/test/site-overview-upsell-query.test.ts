/**
 * @vitest-environment jsdom
 */

import { DotcomPlans } from '@automattic/api-core';
import { vi } from 'vitest';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { queryClient } from '../../../test-utils';
import {
	ensureSiteOverviewUpsells,
	siteOverviewUpsellQuery,
} from '../utils/site-overview-upsell-query';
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

function getDecision( experiment: 'planOffer' | 'upgradeButton' ) {
	return queryClient.getQueryData( siteOverviewUpsellQuery( experiment ).queryKey );
}

describe( 'ensureSiteOverviewUpsells', () => {
	beforeEach( () => {
		mockLoadExperimentAssignment.mockReset();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	test( 'leaves a paid site out of both experiments', async () => {
		await ensureSiteOverviewUpsells( {
			...freeSite,
			plan: { product_slug: DotcomPlans.PERSONAL, is_free: false },
		} as unknown as Site );

		expect( mockLoadExperimentAssignment ).not.toHaveBeenCalled();
	} );

	test( 'settles both of a Free site’s variations', async () => {
		mockLoadExperimentAssignment.mockImplementation( async ( name ) =>
			assignment( name, name === PLAN_OFFER_EXPERIMENT ? 'plan_offer' : 'control' )
		);

		await ensureSiteOverviewUpsells( freeSite );

		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( PLAN_OFFER_EXPERIMENT );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith( UPGRADE_BUTTON_EXPERIMENT );
		expect( getDecision( 'planOffer' ) ).toEqual( { variation: 'plan_offer', timedOut: false } );
		expect( getDecision( 'upgradeButton' ) ).toEqual( { variation: 'control', timedOut: false } );
	} );

	test( 'settles on control when ExPlat throws', async () => {
		mockLoadExperimentAssignment.mockRejectedValue( new Error( 'No assignment' ) );

		await ensureSiteOverviewUpsells( freeSite );

		expect( getDecision( 'planOffer' ) ).toEqual( { variation: 'control', timedOut: false } );
	} );

	test( 'stops waiting after two seconds and keeps only the slow experiment on control', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockImplementation( ( name ) =>
			name === PLAN_OFFER_EXPERIMENT
				? new Promise( () => {} )
				: Promise.resolve( assignment( name, 'upgrade_button' ) )
		);

		const load = ensureSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );
		await load;

		expect( getDecision( 'planOffer' ) ).toEqual( { variation: 'control', timedOut: true } );
		expect( getDecision( 'upgradeButton' ) ).toEqual( {
			variation: 'upgrade_button',
			timedOut: false,
		} );
	} );

	test( 'keeps the first outcome, so a late assignment can’t change the page', async () => {
		vi.useFakeTimers();
		const answers: Array< () => void > = [];
		mockLoadExperimentAssignment.mockImplementation(
			( name ) =>
				new Promise( ( resolve ) =>
					answers.push( () => resolve( assignment( name, 'plan_offer' ) ) )
				)
		);

		const load = ensureSiteOverviewUpsells( freeSite );
		await vi.advanceTimersByTimeAsync( 2000 );
		await load;
		answers.forEach( ( answer ) => answer() );
		await vi.advanceTimersByTimeAsync( 0 );
		await ensureSiteOverviewUpsells( freeSite );

		expect( getDecision( 'planOffer' ) ).toEqual( { variation: 'control', timedOut: true } );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledTimes( 2 );
	} );
} );
