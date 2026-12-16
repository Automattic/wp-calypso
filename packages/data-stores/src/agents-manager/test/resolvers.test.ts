import { apiFetch } from '@wordpress/data-controls';
import { type MockedFunction, vi } from 'vitest';
import { canAccessWpcomApis } from '../../wpcom-request';
import { setHasLoaded, setIsLoading, setIsWebMcpDisabled } from '../actions';
import { getAgentsManagerState } from '../resolvers';

vi.mock( '../../wpcom-request', () => ( {
	__esModule: true,
	default: vi.fn(),
	canAccessWpcomApis: vi.fn(),
} ) );

const mockCanAccessWpcomApis = canAccessWpcomApis as MockedFunction< typeof canAccessWpcomApis >;

describe( 'Agents Manager resolvers', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'skips persisted state requests when the host opts out', () => {
		const shouldUsePersistedState = vi.fn( () => false );
		const resolver = getAgentsManagerState( shouldUsePersistedState );

		expect( resolver.next().value ).toEqual( setHasLoaded( true ) );
		expect( resolver.next().done ).toBe( true );
		expect( shouldUsePersistedState ).toHaveBeenCalledTimes( 1 );
		expect( mockCanAccessWpcomApis ).not.toHaveBeenCalled();
	} );

	it( 'loads persisted state when the host opts in', () => {
		mockCanAccessWpcomApis.mockReturnValue( false );
		const resolver = getAgentsManagerState( () => true );

		expect( resolver.next().value ).toEqual( setIsLoading( true ) );
		expect( resolver.next().value ).toEqual(
			apiFetch( {
				global: true,
				path: '/agents-manager/open-state',
			} )
		);
	} );

	it.each( [
		[ 'the user turned them off', true, { 'agents-manager-webmcp-disabled': true }, true ],
		[ 'WordPress.com has no setting saved', true, {}, false ],
		[ 'Jetpack passes the setting on', false, { 'agents-manager-webmcp-disabled': false }, false ],
		[ 'an older Jetpack drops the setting', false, {}, true ],
	] )(
		'sets whether the WebMCP site tools are off when %s',
		( _case, isFromWpcom, state, isWebMcpDisabled ) => {
			mockCanAccessWpcomApis.mockReturnValue( isFromWpcom );
			const resolver = getAgentsManagerState( () => true );
			resolver.next();
			resolver.next();

			expect( resolver.next( state ).value ).toEqual( setIsWebMcpDisabled( isWebMcpDisabled ) );
		}
	);

	it( 'turns the WebMCP site tools off when the state request fails', () => {
		mockCanAccessWpcomApis.mockReturnValue( false );
		const resolver = getAgentsManagerState( () => true );
		resolver.next();
		resolver.next();

		expect( resolver.throw( new Error( 'Offline' ) ).value ).toEqual( setIsWebMcpDisabled( true ) );
	} );
} );
