/**
 * @vitest-environment jsdom
 */

import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { sendVerificationSignal } from 'calypso/lib/user/verification-checker';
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
		getState: () => ( {} ),
		dispatch: vi.fn(),
	},
} );

const noticesFrom = ( context ) =>
	context.store.dispatch.mock.calls.filter( ( [ action ] ) => action?.type === 'NOTICE_CREATE' );

describe( 'emailVerification', () => {
	let assign;

	beforeEach( () => {
		vi.useFakeTimers();
		assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );
	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	} );

	it.each( [ '/me/account', '/settings/account' ] )(
		'sends a verification result on %s to the Dashboard’s account page',
		( pathname ) => {
			const context = contextFor( pathname, { verified: '1' } );
			const next = vi.fn();

			emailVerification( context, next );
			vi.runAllTimers();

			expect( assign ).toHaveBeenCalledWith( dashboardLink( '/me/account?verified=1' ) );
			expect( next ).not.toHaveBeenCalled();
			expect( noticesFrom( context ) ).toHaveLength( 0 );
		}
	);

	it( 'carries an email change result and its reason to the Dashboard', () => {
		const context = contextFor( '/me/account', {
			new_email_result: '0',
			new_email_error: 'email_in_use',
		} );

		emailVerification( context, vi.fn() );

		expect( assign ).toHaveBeenCalledWith(
			dashboardLink( '/me/account?new_email_result=0&new_email_error=email_in_use' )
		);
	} );

	it( 'hands the route on without a result to report', () => {
		const context = contextFor( '/me/account', {} );
		const next = vi.fn();

		emailVerification( context, next );

		expect( assign ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'reports a failed email change on any other route', () => {
		const context = contextFor( '/home', { new_email_result: '0' } );
		const next = vi.fn();

		emailVerification( context, next );
		// Notices dispatched during the page load are cleared by it, so this one waits.
		expect( noticesFrom( context ) ).toHaveLength( 0 );

		vi.runAllTimers();

		const [ [ action ] ] = noticesFrom( context );
		expect( action.notice.status ).toBe( 'is-error' );
		expect( action.notice.text ).toMatch( /invalid or has expired/ );
		expect( context.page.replace ).toHaveBeenCalledWith( '/home' );
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'names a taken address rather than blaming the link', () => {
		const context = contextFor( '/home', {
			new_email_result: '0',
			new_email_error: 'email_in_use',
		} );

		emailVerification( context, vi.fn() );
		vi.runAllTimers();

		const [ [ action ] ] = noticesFrom( context );
		expect( action.notice.text ).toMatch( /already used by another WordPress\.com account/ );
	} );

	// The reason is optional, so an unrecognised one has to read as before rather than as nothing.
	it( 'falls back to the generic message for a reason it does not know', () => {
		const context = contextFor( '/home', {
			new_email_result: '0',
			new_email_error: 'something_new',
		} );

		emailVerification( context, vi.fn() );
		vi.runAllTimers();

		const [ [ action ] ] = noticesFrom( context );
		expect( action.notice.text ).toMatch( /invalid or has expired/ );
	} );

	it( 'confirms an email change that worked', () => {
		const context = contextFor( '/home', { new_email_result: '1' } );

		emailVerification( context, vi.fn() );
		vi.runAllTimers();

		const [ [ action ] ] = noticesFrom( context );
		expect( action.notice.status ).toBe( 'is-success' );
		expect( action.notice.text ).toMatch( /Email address updated/ );
		expect( context.page.replace ).toHaveBeenCalledWith( '/home' );
	} );

	// A failed verification link is otherwise silent, the same dead end as a failed change.
	it( 'reports a verification link that did not work', () => {
		const context = contextFor( '/home', { verified: '0' } );

		emailVerification( context, vi.fn() );
		vi.runAllTimers();

		const [ [ action ] ] = noticesFrom( context );
		expect( action.notice.status ).toBe( 'is-error' );
		expect( action.notice.text ).toMatch( /invalid or has expired/ );
		expect( context.page.replace ).toHaveBeenCalledWith( '/home' );
	} );

	// Storage throws when it is disabled or full, and this only tells other tabs.
	it( 'still confirms a verified email when other tabs cannot be told', () => {
		sendVerificationSignal.mockImplementationOnce( () => {
			throw new Error( 'storage disabled' );
		} );
		const context = contextFor( '/home', { verified: '1' } );

		expect( () => emailVerification( context, vi.fn() ) ).not.toThrow();
		vi.runAllTimers();

		expect( noticesFrom( context ) ).toHaveLength( 1 );
	} );
} );
