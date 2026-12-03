import { type MockedFunction, vi } from 'vitest';
import { loadWpcomExperimentAssignment } from 'calypso/lib/explat';
import {
	CHECKOUT_SUPPORT_ASSIGNMENT_TIMEOUT_MS,
	CHECKOUT_SUPPORT_EXPERIMENT,
	loadCheckoutSupportAssignment,
} from '../checkout-support-routing';

vi.mock( 'calypso/lib/explat', () => ( {
	loadWpcomExperimentAssignment: vi.fn(),
} ) );

const mockLoadExperimentAssignment = loadWpcomExperimentAssignment as MockedFunction<
	typeof loadWpcomExperimentAssignment
>;

const assignment = ( variationName: string | null ) => ( {
	experimentName: CHECKOUT_SUPPORT_EXPERIMENT,
	variationName,
	retrievedTimestamp: 0,
	ttl: 60,
} );

describe( 'loadCheckoutSupportAssignment', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	afterEach( () => {
		vi.useRealTimers();
	} );

	// The experiment's variation names differ from the Help Center's for the human-only group.
	it.each( [
		[ 'control', 'control' ],
		[ 'human', 'human_only' ],
		[ 'hybrid', 'hybrid' ],
	] )( 'returns the experiment variation %s as %s', async ( variationName, variation ) => {
		mockLoadExperimentAssignment.mockResolvedValue( assignment( variationName ) );

		await expect( loadCheckoutSupportAssignment() ).resolves.toEqual( {
			variation,
			timedOut: false,
			durationMs: expect.any( Number ),
		} );
		expect( mockLoadExperimentAssignment ).toHaveBeenCalledWith(
			'wpcom_help_center_checkout_to_human'
		);
	} );

	it( 'returns no variation when the user is not in the experiment', async () => {
		mockLoadExperimentAssignment.mockResolvedValue( assignment( null ) );

		await expect( loadCheckoutSupportAssignment() ).resolves.toMatchObject( {
			variation: undefined,
			timedOut: false,
		} );
	} );

	it( 'ignores variations it does not know', async () => {
		mockLoadExperimentAssignment.mockResolvedValue( assignment( 'treatment' ) );

		await expect( loadCheckoutSupportAssignment() ).resolves.toMatchObject( {
			variation: undefined,
			timedOut: false,
		} );
	} );

	it( 'returns no variation when the assignment fails', async () => {
		mockLoadExperimentAssignment.mockRejectedValue( new Error( 'Network error' ) );

		await expect( loadCheckoutSupportAssignment() ).resolves.toMatchObject( {
			variation: undefined,
			timedOut: false,
		} );
	} );

	it( 'says how long the assignment took', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockReturnValue(
			new Promise( ( resolve ) => setTimeout( () => resolve( assignment( 'hybrid' ) ), 300 ) )
		);

		const result = loadCheckoutSupportAssignment();
		await vi.advanceTimersByTimeAsync( 300 );

		await expect( result ).resolves.toEqual( {
			variation: 'hybrid',
			timedOut: false,
			durationMs: 300,
		} );
	} );

	it( 'returns no variation when the assignment takes too long, and says it timed out', async () => {
		vi.useFakeTimers();
		mockLoadExperimentAssignment.mockReturnValue( new Promise( () => {} ) );

		const result = loadCheckoutSupportAssignment();
		await vi.advanceTimersByTimeAsync( CHECKOUT_SUPPORT_ASSIGNMENT_TIMEOUT_MS );

		await expect( result ).resolves.toEqual( {
			variation: undefined,
			timedOut: true,
			durationMs: CHECKOUT_SUPPORT_ASSIGNMENT_TIMEOUT_MS,
		} );
	} );
} );
