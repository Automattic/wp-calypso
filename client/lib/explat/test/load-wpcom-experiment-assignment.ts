/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import { loadWpcomExperimentAssignment } from '../index';

vi.mock( 'calypso/lib/wp', () => ( { default: { req: { get: vi.fn() } } } ) );
vi.mock( '../internals/anon-id', () => ( {
	initializeAnonId: async () => null,
	getAnonId: async () => null,
} ) );

describe( 'loadWpcomExperimentAssignment', () => {
	/**
	 * ExPlat returns an experiment only from the platform it's set up on, so asking the calypso
	 * platform for a wpcom experiment put nobody in it.
	 */
	it( 'returns the variation assigned on the wpcom platform', async () => {
		vi.mocked( wpcom.req.get ).mockImplementation( async ( { path }: { path: string } ) =>
			path === '/experiments/0.1.0/assignments/wpcom'
				? { variations: { wpcom_test_experiment: 'treatment' }, ttl: 60 }
				: { variations: {}, ttl: 60 }
		);

		const assignment = await loadWpcomExperimentAssignment( 'wpcom_test_experiment' );

		expect( assignment.variationName ).toBe( 'treatment' );
	} );
} );
