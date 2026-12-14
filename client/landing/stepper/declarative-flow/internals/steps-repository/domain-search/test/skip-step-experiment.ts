/**
 * @vitest-environment jsdom
 */
import { isEnabled } from '@automattic/calypso-config';
import { renderHook } from '@testing-library/react';
import { type MockedFunction, vi } from 'vitest';
import { useExperiment } from 'calypso/lib/explat';
import { useDomainSearchSkipStepExperiment } from '../skip-step-experiment';

vi.mock( '@automattic/calypso-config', () => ( {
	isEnabled: vi.fn( () => false ),
} ) );

vi.mock( 'calypso/lib/explat', () => ( {
	useExperiment: vi.fn(),
} ) );

const EXPERIMENT_NAME = 'calypso_signup_onboarding_domain_skip_step_202612';
const mockUseExperiment = useExperiment as MockedFunction< typeof useExperiment >;

const assignedTo = ( variationName: string | null, isLoading = false ) =>
	mockUseExperiment.mockReturnValue( [
		isLoading,
		{ experimentName: EXPERIMENT_NAME, variationName, retrievedTimestamp: Date.now(), ttl: 60 },
	] );

describe( 'useDomainSearchSkipStepExperiment', () => {
	beforeEach( () => {
		mockUseExperiment.mockReset();
		vi.mocked( isEnabled ).mockReturnValue( false );
	} );

	it( 'only makes the onboarding flow eligible', () => {
		assignedTo( null );

		renderHook( () => useDomainSearchSkipStepExperiment( 'onboarding' ) );
		expect( mockUseExperiment ).toHaveBeenLastCalledWith( EXPERIMENT_NAME, { isEligible: true } );

		renderHook( () => useDomainSearchSkipStepExperiment( 'ai-site-builder-onboarding' ) );
		expect( mockUseExperiment ).toHaveBeenLastCalledWith( EXPERIMENT_NAME, { isEligible: false } );
	} );

	it( 'is on only once the user is assigned to the treatment', () => {
		const isOn = () =>
			renderHook( () => useDomainSearchSkipStepExperiment( 'onboarding' ) ).result.current;

		assignedTo( 'treatment' );
		expect( isOn() ).toBe( true );

		assignedTo( 'treatment', true );
		expect( isOn() ).toBe( false );

		assignedTo( 'control' );
		expect( isOn() ).toBe( false );

		assignedTo( null );
		expect( isOn() ).toBe( false );
	} );

	it( 'turns on in onboarding with the preview flag, whatever the assignment', () => {
		vi.mocked( isEnabled ).mockImplementation(
			( name ) => name === 'domain-search/onboarding-skip-step'
		);
		assignedTo( 'control' );

		expect(
			renderHook( () => useDomainSearchSkipStepExperiment( 'onboarding' ) ).result.current
		).toBe( true );
		expect(
			renderHook( () => useDomainSearchSkipStepExperiment( 'ai-site-builder-onboarding' ) ).result
				.current
		).toBe( false );
	} );
} );
