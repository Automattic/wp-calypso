/**
 * @vitest-environment jsdom
 */
import { disable, enable } from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import {
	FREE_PLAN_TRIAL_EXPERIMENT,
	FREE_PLAN_TRIAL_FLAG,
	useFreePlanTrialVariant,
} from '../use-free-plan-trial-variant';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );

function mockAssignment( variationName: string | null, isLoading = false ) {
	mockUseExperiment.mockReturnValue( [
		isLoading,
		isLoading
			? null
			: {
					experimentName: FREE_PLAN_TRIAL_EXPERIMENT,
					variationName,
					retrievedTimestamp: Date.now(),
					ttl: 60,
				},
	] );
}

describe( 'useFreePlanTrialVariant', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
	} );

	afterEach( () => {
		disable( FREE_PLAN_TRIAL_FLAG );
	} );

	it( 'returns control without requesting an assignment while the flag is off', () => {
		disable( FREE_PLAN_TRIAL_FLAG );
		mockAssignment( 'treatment' );

		const { result } = renderHook( () => useFreePlanTrialVariant( { isEligible: true } ) );

		expect( result.current ).toEqual( [ false, null ] );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: false,
		} );
	} );

	it( 'returns control without requesting an assignment for ineligible users', () => {
		enable( FREE_PLAN_TRIAL_FLAG );
		mockAssignment( 'treatment' );

		const { result } = renderHook( () => useFreePlanTrialVariant( { isEligible: false } ) );

		expect( result.current ).toEqual( [ false, null ] );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: false,
		} );
	} );

	it( 'returns the assigned variation for eligible users while the flag is on', () => {
		enable( FREE_PLAN_TRIAL_FLAG );
		mockAssignment( 'treatment' );

		const { result } = renderHook( () => useFreePlanTrialVariant( { isEligible: true } ) );

		expect( result.current ).toEqual( [ false, 'treatment' ] );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: true,
		} );
	} );

	it( 'reports loading while the assignment is requested', () => {
		enable( FREE_PLAN_TRIAL_FLAG );
		mockAssignment( null, true );

		const { result } = renderHook( () => useFreePlanTrialVariant( { isEligible: true } ) );

		expect( result.current ).toEqual( [ true, null ] );
	} );
} );
