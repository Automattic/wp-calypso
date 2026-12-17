/**
 * @vitest-environment jsdom
 */
import {
	QueryClient,
	QueryClientProvider,
	focusManager,
	onlineManager,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import {
	AUTOMATTICIAN_CHECK_DEADLINE_MS,
	useDesignCandidatesEnabled,
} from '../use-design-candidates-enabled';
import type { ReactNode } from 'react';

let mockFlagOn = false;
const mockIsAutomattician = vi.fn();

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: { isEnabled: ( flag: string ) => mockFlagOn && flag === 'site-spec/design-candidates' },
} ) );

vi.mock( '@automattic/api-queries', () => ( {
	isAutomatticianQuery: () => ( {
		queryKey: [ 'is-automattician' ],
		queryFn: () => mockIsAutomattician(),
	} ),
} ) );

const render = ( requested: boolean, retry: number | false = false, deadlineMs?: number ) => {
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry } } } );
	return renderHook( () => useDesignCandidatesEnabled( requested, deadlineMs ), {
		wrapper: ( { children }: { children: ReactNode } ) => (
			<QueryClientProvider client={ queryClient }>{ children }</QueryClientProvider>
		),
	} );
};

describe( 'useDesignCandidatesEnabled', () => {
	beforeEach( () => {
		mockFlagOn = false;
		mockIsAutomattician.mockReset();
	} );

	it( 'is on with the flag, and does not check the user', () => {
		mockFlagOn = true;
		const { result } = render( true );

		expect( result.current ).toEqual( { isEnabled: true, isLoading: false } );
		expect( mockIsAutomattician ).not.toHaveBeenCalled();
	} );

	it( 'is off when nothing asks for it, and does not check the user', () => {
		const { result } = render( false );

		expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );
		expect( mockIsAutomattician ).not.toHaveBeenCalled();
	} );

	it( 'loads, then turns on for an Automattician who asks for it', async () => {
		mockIsAutomattician.mockResolvedValue( true );
		const { result } = render( true );

		expect( result.current ).toEqual( { isEnabled: false, isLoading: true } );
		await waitFor( () =>
			expect( result.current ).toEqual( { isEnabled: true, isLoading: false } )
		);
	} );

	it( 'stays off for a user who is not an Automattician', async () => {
		mockIsAutomattician.mockResolvedValue( false );
		const { result } = render( true );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.isEnabled ).toBe( false );
	} );

	it( 'does not retry a failed check, so the step does not wait for retries', async () => {
		mockIsAutomattician.mockRejectedValue( new Error( 'offline' ) );
		const { result } = render( true, 3 );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.isEnabled ).toBe( false );
		expect( mockIsAutomattician ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'stays off when the check fails', async () => {
		mockIsAutomattician.mockRejectedValue( new Error( 'offline' ) );
		const { result } = render( true );

		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );
		expect( result.current.isEnabled ).toBe( false );
	} );

	it( 'does not check again on window focus after a failed check', async () => {
		mockIsAutomattician.mockRejectedValueOnce( new Error( 'offline' ) );
		mockIsAutomattician.mockReturnValue( new Promise( () => {} ) );
		const { result } = render( true );
		await waitFor( () => expect( result.current.isLoading ).toBe( false ) );

		try {
			await act( async () => {
				focusManager.setFocused( false );
				focusManager.setFocused( true );
				await new Promise( ( resolve ) => setTimeout( resolve, 20 ) );
			} );

			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );
			expect( mockIsAutomattician ).toHaveBeenCalledTimes( 1 );
		} finally {
			focusManager.setFocused( undefined );
		}
	} );

	it( 'stops waiting at the deadline, and keeps the picker off after a late answer', async () => {
		vi.useFakeTimers();
		try {
			let answer: ( value: boolean ) => void = () => {};
			mockIsAutomattician.mockReturnValue( new Promise( ( resolve ) => ( answer = resolve ) ) );
			const { result } = render( true, false, AUTOMATTICIAN_CHECK_DEADLINE_MS );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: true } );

			act( () => {
				vi.advanceTimersByTime( AUTOMATTICIAN_CHECK_DEADLINE_MS );
			} );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );

			await act( async () => {
				answer( true );
				await vi.runAllTimersAsync();
			} );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'has no deadline when the caller gives none, and keeps a late answer', async () => {
		vi.useFakeTimers();
		try {
			let answer: ( value: boolean ) => void = () => {};
			mockIsAutomattician.mockReturnValue( new Promise( ( resolve ) => ( answer = resolve ) ) );
			const { result } = render( true );

			act( () => {
				vi.advanceTimersByTime( AUTOMATTICIAN_CHECK_DEADLINE_MS * 2 );
			} );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: true } );

			await act( async () => {
				answer( true );
				await vi.runAllTimersAsync();
			} );
			expect( result.current ).toEqual( { isEnabled: true, isLoading: false } );
		} finally {
			vi.useRealTimers();
		}
	} );

	it( 'waits on a check that starts offline, and a reconnect after the deadline changes nothing', async () => {
		vi.useFakeTimers();
		onlineManager.setOnline( false );
		try {
			mockIsAutomattician.mockReturnValue( new Promise( () => {} ) );
			const { result } = render( true, false, AUTOMATTICIAN_CHECK_DEADLINE_MS );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: true } );

			act( () => {
				vi.advanceTimersByTime( AUTOMATTICIAN_CHECK_DEADLINE_MS );
			} );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );

			await act( async () => {
				onlineManager.setOnline( true );
				await vi.runAllTimersAsync();
			} );
			expect( result.current ).toEqual( { isEnabled: false, isLoading: false } );
		} finally {
			onlineManager.setOnline( true );
			vi.useRealTimers();
		}
	} );

	it( 'keeps a "yes" that arrives before the deadline', async () => {
		vi.useFakeTimers();
		try {
			let answer: ( value: boolean ) => void = () => {};
			mockIsAutomattician.mockReturnValue( new Promise( ( resolve ) => ( answer = resolve ) ) );
			const { result } = render( true, false, AUTOMATTICIAN_CHECK_DEADLINE_MS );

			await act( async () => {
				answer( true );
				await vi.advanceTimersByTimeAsync( 10 );
			} );
			expect( result.current ).toEqual( { isEnabled: true, isLoading: false } );

			act( () => {
				vi.advanceTimersByTime( AUTOMATTICIAN_CHECK_DEADLINE_MS );
			} );
			expect( result.current ).toEqual( { isEnabled: true, isLoading: false } );
		} finally {
			vi.useRealTimers();
		}
	} );
} );
