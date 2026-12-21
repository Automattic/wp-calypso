/**
 * @vitest-environment jsdom
 */

import { disable, enable } from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import { APP_CONTEXT_DEFAULT_CONFIG, AppProvider } from '../../../../app/context';
import { useLocale } from '../../../../app/locale';
import {
	AGENT_DISCOVERY_EXPERIMENT,
	AGENT_DISCOVERY_FORCE_TREATMENT_FLAG,
	useIsAgentDiscoveryTreatment,
} from '../use-is-agent-discovery-treatment';
import type { Site } from '@automattic/api-core';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

vi.mock( '../../../../app/locale', () => ( {
	useLocale: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );
const mockUseLocale = vi.mocked( useLocale );

const freeSimpleSite = {
	ID: 123,
	jetpack: false,
	is_wpcom_atomic: false,
	plan: { product_slug: 'free_plan' },
	capabilities: { manage_options: true },
} as Site;
const paidSimpleSite = { ...freeSimpleSite, plan: { product_slug: 'value_bundle' } } as Site;
const freeP2 = { ...freeSimpleSite, options: { is_wpforteams_site: true } } as Site;
const freeSiteThatHadTheAgent = { ...freeSimpleSite, big_sky_enabled: true } as Site;

function createExperimentAssignment( variationName: string | null ) {
	return {
		experimentName: AGENT_DISCOVERY_EXPERIMENT,
		variationName,
		retrievedTimestamp: Date.now(),
		ttl: 60,
	};
}

function renderTreatmentHook( site: Site, agentDiscovery = true ) {
	const config = {
		...APP_CONTEXT_DEFAULT_CONFIG,
		supports: { ...APP_CONTEXT_DEFAULT_CONFIG.supports, agentDiscovery },
	};
	return renderHook( () => useIsAgentDiscoveryTreatment( site ), {
		wrapper: ( { children } ) => <AppProvider config={ config }>{ children }</AppProvider>,
	} );
}

describe( 'useIsAgentDiscoveryTreatment', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		mockUseLocale.mockReturnValue( 'en' );
	} );

	test.each( [
		[ true, 'wp_agent_promotion' ],
		[ false, 'control' ],
		[ false, null ],
	] )( 'returns %s for an eligible site assigned %s', ( isTreatment, variationName ) => {
		mockUseExperiment.mockReturnValue( [ false, createExperimentAssignment( variationName ) ] );

		const { result } = renderTreatmentHook( freeSimpleSite );

		expect( mockUseExperiment ).toHaveBeenCalledWith( AGENT_DISCOVERY_EXPERIMENT, {
			isEligible: true,
		} );
		expect( result.current ).toBe( isTreatment );
	} );

	test.each( [
		[ 'a paid Simple site', paidSimpleSite ],
		[ 'a P2 on the Free plan', freeP2 ],
		[ 'a Free site that already had the agent', freeSiteThatHadTheAgent ],
	] )( 'keeps %s out of the experiment', ( _, site ) => {
		mockUseExperiment.mockReturnValue( [
			false,
			createExperimentAssignment( 'wp_agent_promotion' ),
		] );

		const { result } = renderTreatmentHook( site );

		expect( mockUseExperiment ).toHaveBeenCalledWith( AGENT_DISCOVERY_EXPERIMENT, {
			isEligible: false,
		} );
		expect( result.current ).toBe( false );
	} );

	test.each( [
		[ true, 'en-gb' ],
		[ false, 'de' ],
	] )( 'sets eligibility to %s for the %s locale', ( isEligible, locale ) => {
		mockUseLocale.mockReturnValue( locale );
		mockUseExperiment.mockReturnValue( [
			false,
			createExperimentAssignment( 'wp_agent_promotion' ),
		] );

		const { result } = renderTreatmentHook( freeSimpleSite );

		expect( mockUseExperiment ).toHaveBeenCalledWith( AGENT_DISCOVERY_EXPERIMENT, { isEligible } );
		expect( result.current ).toBe( isEligible );
	} );

	test( 'keeps an eligible site out of the experiment in an app that does not run it', () => {
		mockUseExperiment.mockReturnValue( [
			false,
			createExperimentAssignment( 'wp_agent_promotion' ),
		] );

		const { result } = renderTreatmentHook( freeSimpleSite, false );

		expect( mockUseExperiment ).toHaveBeenCalledWith( AGENT_DISCOVERY_EXPERIMENT, {
			isEligible: false,
		} );
		expect( result.current ).toBe( false );
	} );

	describe( 'with the QA flag on', () => {
		beforeEach( () => {
			enable( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );
		} );

		afterEach( () => {
			disable( AGENT_DISCOVERY_FORCE_TREATMENT_FLAG );
		} );

		test( 'puts an eligible site in the treatment without assigning it', () => {
			mockUseExperiment.mockReturnValue( [ true, null ] );

			const { result } = renderTreatmentHook( freeSimpleSite );

			expect( mockUseExperiment ).toHaveBeenCalledWith( AGENT_DISCOVERY_EXPERIMENT, {
				isEligible: false,
			} );
			expect( result.current ).toBe( true );
		} );

		test( 'leaves an ineligible site out of the treatment', () => {
			mockUseExperiment.mockReturnValue( [ false, null ] );

			const { result } = renderTreatmentHook( paidSimpleSite );

			expect( result.current ).toBe( false );
		} );
	} );
} );
