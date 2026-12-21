/**
 * Tests for the onboarding Name Pulse experiment hook.
 *
 * Run with:
 * yarn test-client client/landing/stepper/declarative-flow/internals/steps-repository/domain-search/test/name-pulse-experiment.ts
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { type MockedFunction, vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import { useNamePulseExperiment } from '../name-pulse-experiment';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const mockUseExperiment = useExperiment as MockedFunction< typeof useExperiment >;

const assignedTo = ( variationName: string | null ) =>
	mockUseExperiment.mockReturnValue( [
		false,
		{
			experimentName: 'calypso_signup_onboarding_domain_search_name_pulse_202612',
			variationName,
			retrievedTimestamp: Date.now(),
			ttl: 60,
		},
	] );

describe( 'useNamePulseExperiment', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
	} );

	it( 'only makes the onboarding flow eligible', () => {
		mockUseExperiment.mockReturnValue( [ false, null ] );

		renderHook( () => useNamePulseExperiment( 'onboarding' ) );
		expect( mockUseExperiment ).toHaveBeenLastCalledWith(
			'calypso_signup_onboarding_domain_search_name_pulse_202612',
			{ isEligible: true }
		);

		renderHook( () => useNamePulseExperiment( 'ai-site-builder-onboarding' ) );
		expect( mockUseExperiment ).toHaveBeenLastCalledWith(
			'calypso_signup_onboarding_domain_search_name_pulse_202612',
			{ isEligible: false }
		);
	} );

	it( 'returns the assigned variation', () => {
		assignedTo( 'name_pulse_select' );

		const { result } = renderHook( () => useNamePulseExperiment( 'onboarding' ) );

		expect( result.current ).toEqual( { isLoading: false, variation: 'name_pulse_select' } );
	} );

	it( 'falls back to control without an assignment or with an unknown variation', () => {
		assignedTo( null );
		expect(
			renderHook( () => useNamePulseExperiment( 'onboarding' ) ).result.current.variation
		).toBe( 'control' );

		assignedTo( 'name_pulse_tone_down' );
		expect(
			renderHook( () => useNamePulseExperiment( 'onboarding' ) ).result.current.variation
		).toBe( 'control' );
	} );

	it( 'reports loading while the assignment is fetched', () => {
		mockUseExperiment.mockReturnValue( [ true, null ] );

		const { result } = renderHook( () => useNamePulseExperiment( 'onboarding' ) );

		expect( result.current ).toEqual( { isLoading: true, variation: 'control' } );
	} );
} );
