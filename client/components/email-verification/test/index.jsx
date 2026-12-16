/**
 * @vitest-environment jsdom
 */

import { vi } from 'vitest';
import emailVerification from '..';

vi.mock( 'calypso/lib/user/verification-checker', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		sendVerificationSignal: vi.fn(),
	} )
);

const contextFor = ( pathname, query ) => ( {
	pathname,
	canonicalPath: pathname,
	query,
	page: { replace: vi.fn() },
	store: {
		dispatch: vi.fn(),
	},
} );

const noticesFrom = ( context ) =>
	context.store.dispatch.mock.calls.filter( ( [ action ] ) => action?.type === 'NOTICE_CREATE' );

describe( 'emailVerification', () => {
	beforeEach( () => vi.useFakeTimers() );
	afterEach( () => vi.useRealTimers() );

	// Only the forwarding route is held back; anywhere else has to speak, or nothing does.
	it( 'still reports an email change result anywhere else it lands', () => {
		const context = contextFor( '/home', { new_email_result: '0' } );

		emailVerification( context, vi.fn() );
		vi.runAllTimers();

		expect( noticesFrom( context ) ).toHaveLength( 1 );
	} );
} );
