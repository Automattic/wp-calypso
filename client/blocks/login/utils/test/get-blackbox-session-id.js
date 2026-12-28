/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import { createBlackboxInstance } from '../__mocks__/blackbox-instance';
import { loadBlackboxSdk } from '../blackbox-sdk';
import { activateBlackboxSurface } from '../blackbox-surface';
import { getBlackboxSessionId } from '../get-blackbox-session-id';

vi.mock( '../blackbox-sdk', () => ( {
	loadBlackboxSdk: vi.fn( () => Promise.resolve() ),
} ) );

const tick = async () => {
	for ( let i = 0; i < 20; i++ ) {
		await Promise.resolve();
	}
};

describe( 'getBlackboxSessionId', () => {
	let sdk;
	beforeEach( () => {
		vi.useFakeTimers();
		loadBlackboxSdk.mockReset().mockResolvedValue( undefined );
		sdk = createBlackboxInstance();
		window.Blackbox = sdk.api;
	} );
	afterEach( () => {
		delete window.Blackbox;
		vi.useRealTimers();
	} );

	test( 'flushes before returning an ID and releases its subscription', async () => {
		await expect( getBlackboxSessionId( 'login-key', undefined, 'login' ) ).resolves.toBe( 'sid' );
		expect( loadBlackboxSdk ).toHaveBeenCalledWith( 'login-key', 'login' );
		expect( sdk.api.flush ).toHaveBeenCalledWith( { deadlineMs: 5000 } );
		expect( sdk.listeners.size ).toBe( 0 );
	} );

	test.each( [
		[ 'login-key', 'login' ],
		[ 'signup-key', 'signup' ],
		[ 'login-key', 'password_reset' ],
	] )(
		'passes collect flow through configureBlackbox before flush (%s, %s)',
		async ( apiKey, flow ) => {
			await getBlackboxSessionId( apiKey, undefined, flow );
			expect( sdk.api.configure ).toHaveBeenCalledWith(
				expect.objectContaining( { apiKey, flow } )
			);
		}
	);

	test( 'with fresh, retires the session after switching the flow and returns its replacement', async () => {
		sdk.api.reset.mockImplementation( () =>
			sdk.setState( { status: 'ready', sessionId: 'fresh' } )
		);
		await expect(
			getBlackboxSessionId( 'login-key', undefined, 'login', { fresh: true } )
		).resolves.toBe( 'fresh' );
		expect( sdk.api.configure ).toHaveBeenCalledWith(
			expect.objectContaining( { apiKey: 'login-key', flow: 'login' } )
		);
		expect( sdk.api.reset ).toHaveBeenCalledTimes( 1 );
		expect( sdk.api.configure.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
			sdk.api.reset.mock.invocationCallOrder[ 0 ]
		);
	} );

	test( 'with fresh, cancels without a reset when another surface is active', async () => {
		const inactive = activateBlackboxSurface( 'login-key' );
		const active = activateBlackboxSurface( 'login-key' );
		try {
			await expect(
				getBlackboxSessionId( 'login-key', inactive.signal, 'login', { fresh: true } )
			).resolves.toBeNull();
			expect( sdk.api.reset ).not.toHaveBeenCalled();
			expect( sdk.listeners.size ).toBe( 0 );
		} finally {
			active.deactivate();
			inactive.deactivate();
		}
	} );

	test( 'does not retire the session without fresh', async () => {
		await getBlackboxSessionId( 'login-key', undefined, 'login' );
		expect( sdk.api.reset ).not.toHaveBeenCalled();
	} );

	test.each( [ 'timeout', 'error' ] )( 'retains a valid ID after %s', async ( outcome ) => {
		sdk.api.flush.mockResolvedValue( { sessionId: 'sid', challengePending: false, outcome } );
		await expect( getBlackboxSessionId( 'login-key', undefined, 'login' ) ).resolves.toBe( 'sid' );
	} );

	test( 'continues without an ID when collection fails without a session', async () => {
		sdk.setState( { status: 'loading' } );
		sdk.api.flush.mockResolvedValue( { sessionId: '', challengePending: false, outcome: 'error' } );
		await expect(
			getBlackboxSessionId( 'login-key', undefined, 'login' )
		).resolves.toBeUndefined();
	} );

	test( 'continues without an ID when the SDK is unavailable', async () => {
		delete window.Blackbox;
		await expect(
			getBlackboxSessionId( 'login-key', undefined, 'login' )
		).resolves.toBeUndefined();
	} );

	test( 'bounds script loading and clears the timer', async () => {
		delete window.Blackbox;
		loadBlackboxSdk.mockReturnValue( new Promise( () => {} ) );
		const result = getBlackboxSessionId( 'login-key', undefined, 'login' );
		await vi.advanceTimersByTimeAsync( 5000 );
		await expect( result ).resolves.toBeUndefined();
		expect( vi.getTimerCount() ).toBe( 0 );
	} );

	test( 'waits for a challenge without limiting user interaction time', async () => {
		sdk.api.flush.mockImplementation( async () => {
			expect( sdk.listeners.size ).toBeGreaterThan( 0 );
			sdk.setState( { status: 'challenge', sessionId: 'sid' } );
			return { sessionId: 'sid', challengePending: true, outcome: 'ok' };
		} );
		const submitted = vi.fn();
		const result = getBlackboxSessionId( 'login-key', undefined, 'login' ).then( submitted );
		await vi.advanceTimersByTimeAsync( 60000 );
		expect( submitted ).not.toHaveBeenCalled();
		sdk.setState( { status: 'ready', sessionId: 'sid' } );
		await result;
		expect( submitted ).toHaveBeenCalledWith( 'sid' );
	} );

	test( 'returns the current ID after a challenge replaces the session', async () => {
		sdk.setState( { status: 'challenge', sessionId: 'old' } );
		const result = getBlackboxSessionId( 'login-key', undefined, 'login' );
		await tick();
		sdk.setState( { status: 'ready', sessionId: 'replacement' } );
		await expect( result ).resolves.toBe( 'replacement' );
	} );

	test( 'flushes a replacement when a challenge session expires', async () => {
		sdk.setState( { status: 'challenge', sessionId: 'old' } );
		const result = getBlackboxSessionId( 'login-key', undefined, 'login' );
		await tick();
		sdk.api.flush.mockImplementationOnce( async () => {
			sdk.setState( { status: 'ready', sessionId: 'replacement' } );
			return { sessionId: 'replacement', challengePending: false, outcome: 'ok' };
		} );
		sdk.setState( { status: 'loading' } );
		await expect( result ).resolves.toBe( 'replacement' );
	} );

	test.each( [ 'loading', 'flush', 'challenge' ] )(
		'cancels during %s without releasing a request',
		async ( status ) => {
			const controller = new AbortController();
			if ( status === 'loading' ) {
				loadBlackboxSdk.mockReturnValue( new Promise( () => {} ) );
			} else if ( status === 'flush' ) {
				sdk.api.flush.mockReturnValue( new Promise( () => {} ) );
			} else {
				sdk.setState( { status, sessionId: 'sid' } );
			}
			const result = getBlackboxSessionId( 'login-key', controller.signal, 'login' );
			await tick();
			controller.abort();
			await expect( result ).resolves.toBeNull();
			expect( sdk.listeners.size ).toBe( 0 );
			expect( vi.getTimerCount() ).toBe( 0 );
		}
	);
} );
