/**
 * @vitest-environment jsdom
 */
import { vi } from 'vitest';
import {
	consumeDirectInstallToken,
	createDirectInstallToken,
	hasDirectInstallToken,
} from '../direct-install-token';

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

describe( 'direct install tokens', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
	} );
	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	it( 'accepts a created token once, then rejects it', () => {
		const token = createDirectInstallToken();

		expect( token ).not.toBe( '' );
		expect( consumeDirectInstallToken( token ) ).toBe( true );
		expect( consumeDirectInstallToken( token ) ).toBe( false );
	} );

	it( 'checks a token without consuming it', () => {
		const token = createDirectInstallToken();

		expect( hasDirectInstallToken( token ) ).toBe( true );
		expect( hasDirectInstallToken( token ) ).toBe( true );
		expect( consumeDirectInstallToken( token ) ).toBe( true );
		expect( hasDirectInstallToken( token ) ).toBe( false );
		expect( hasDirectInstallToken( 'not-a-token' ) ).toBe( false );
	} );

	it( 'keeps every token a producer creates until each one is consumed', () => {
		const first = createDirectInstallToken();
		const second = createDirectInstallToken();

		expect( first ).not.toBe( second );
		expect( consumeDirectInstallToken( second ) ).toBe( true );
		expect( consumeDirectInstallToken( first ) ).toBe( true );
	} );

	// A link built outside this tab has no stored token, so it must not start an install.
	it.each( [
		[ 'an unknown string', 'not-a-token' ],
		[ 'the old trusted flag', '1' ],
		[ 'an empty string', '' ],
		[ 'a number', 1 ],
		[ 'an array', [ 'a', 'b' ] ],
		[ 'undefined', undefined ],
	] )( 'rejects %s', ( _label, value ) => {
		createDirectInstallToken();

		expect( consumeDirectInstallToken( value ) ).toBe( false );
	} );

	it( 'rejects a token older than two hours', () => {
		vi.useFakeTimers();
		const token = createDirectInstallToken();

		vi.advanceTimersByTime( TWO_HOURS_MS + 1 );

		expect( consumeDirectInstallToken( token ) ).toBe( false );
	} );

	it( 'accepts a token just under two hours old', () => {
		vi.useFakeTimers();
		const token = createDirectInstallToken();

		vi.advanceTimersByTime( TWO_HOURS_MS - 1000 );

		expect( consumeDirectInstallToken( token ) ).toBe( true );
	} );

	it( 'fails closed when storage throws', () => {
		const token = createDirectInstallToken();
		vi.spyOn( Storage.prototype, 'getItem' ).mockImplementation( () => {
			throw new Error( 'SecurityError' );
		} );

		expect( consumeDirectInstallToken( token ) ).toBe( false );
	} );

	it( 'still returns a token when storage cannot save it, and never accepts that token', () => {
		vi.spyOn( Storage.prototype, 'setItem' ).mockImplementation( () => {
			throw new Error( 'QuotaExceededError' );
		} );

		const token = createDirectInstallToken();

		expect( token ).not.toBe( '' );
		vi.restoreAllMocks();
		expect( consumeDirectInstallToken( token ) ).toBe( false );
	} );
} );
