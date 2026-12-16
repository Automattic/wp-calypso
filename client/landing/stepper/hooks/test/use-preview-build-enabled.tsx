/**
 * @vitest-environment jsdom
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { usePreviewBuildEnabled } from '../use-preview-build-enabled';
import type { ReactNode } from 'react';

let mockFlagOn = false;
const mockIsAutomattician = vi.fn();

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: { isEnabled: ( flag: string ) => mockFlagOn && flag === 'site-spec/preview-build' },
} ) );

vi.mock( '@automattic/api-queries', () => ( {
	isAutomatticianQuery: () => ( {
		queryKey: [ 'is-automattician' ],
		queryFn: () => mockIsAutomattician(),
	} ),
} ) );

const render = ( requested: boolean ) => {
	const queryClient = new QueryClient();
	return renderHook( () => usePreviewBuildEnabled( requested ), {
		wrapper: ( { children }: { children: ReactNode } ) => (
			<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
		),
	} );
};

describe( 'usePreviewBuildEnabled', () => {
	beforeEach( () => {
		mockFlagOn = false;
		mockIsAutomattician.mockReset();
	} );

	it( 'is on for everyone with the flag, without checking the user', () => {
		mockFlagOn = true;
		const { result } = render( true );

		expect( result.current ).toEqual( { isEnabled: true, isLoading: false } );
		expect( mockIsAutomattician ).not.toHaveBeenCalled();
	} );

	it( 'does not check the user when no preview build is needed', () => {
		const { result } = render( false );

		expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );
		expect( mockIsAutomattician ).not.toHaveBeenCalled();
	} );

	it( 'loads, then turns on for an Automattician without the flag', async () => {
		mockIsAutomattician.mockResolvedValue( true );
		const { result } = render( true );

		expect( result.current ).toEqual( { isEnabled: false, isLoading: true } );
		await waitFor( () =>
			expect( result.current ).toEqual( { isEnabled: true, isLoading: false } )
		);
	} );

	it( 'stays off for a customer without the flag', async () => {
		mockIsAutomattician.mockResolvedValue( false );
		const { result } = render( true );

		await waitFor( () =>
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } )
		);
	} );

	it( 'stays off when the check fails', async () => {
		mockIsAutomattician.mockRejectedValue( new Error( 'offline' ) );
		const { result } = render( true );

		await waitFor( () =>
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } )
		);
	} );
} );
