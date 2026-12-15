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
	FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG,
} from '../../constants';
import { useFreePlanTrialOffer } from '../use-free-plan-trial-offer';
import type { FreePlanTrialEligibilityInput } from '../../utils/eligibility';

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const mockUseExperiment = vi.mocked( useExperiment );

const eligible: FreePlanTrialEligibilityInput = {
	isFreePlan: true,
	canManageSite: true,
	isA4ADevSite: false,
	isStagingSite: false,
	hadTrial: false,
	accountCreatedAt: new Date().toISOString(),
};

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

describe( 'useFreePlanTrialOffer', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		mockAssignment( 'treatment' );
	} );

	afterEach( () => {
		disable( FREE_PLAN_TRIAL_FLAG );
		disable( FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG );
	} );

	test( 'returns control without requesting an assignment while the flag is off', () => {
		const { result } = renderHook( () => useFreePlanTrialOffer( eligible ) );

		expect( result.current ).toEqual( {
			isEligible: false,
			isLoading: false,
			variation: 'control',
		} );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: false,
		} );
	} );

	test( 'returns control without requesting an assignment for an ineligible site', () => {
		enable( FREE_PLAN_TRIAL_FLAG );

		const { result } = renderHook( () =>
			useFreePlanTrialOffer( { ...eligible, isFreePlan: false } )
		);

		expect( result.current.variation ).toBe( 'control' );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: false,
		} );
	} );

	test( 'returns the assigned variation for an eligible user while the flag is on', () => {
		enable( FREE_PLAN_TRIAL_FLAG );

		const { result } = renderHook( () => useFreePlanTrialOffer( eligible ) );

		expect( result.current ).toEqual( {
			isEligible: true,
			isLoading: false,
			variation: 'treatment',
		} );
	} );

	test( 'forces the treatment without requesting an assignment for QA', () => {
		enable( FREE_PLAN_TRIAL_FLAG );
		enable( FREE_PLAN_TRIAL_FORCE_TREATMENT_FLAG );
		mockAssignment( null );

		const { result } = renderHook( () => useFreePlanTrialOffer( eligible ) );

		expect( result.current.variation ).toBe( 'treatment' );
		expect( mockUseExperiment ).toHaveBeenCalledWith( FREE_PLAN_TRIAL_EXPERIMENT, {
			isEligible: false,
		} );
	} );
} );
