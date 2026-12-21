import { pollStaticSiteImportSessionUntil } from '../static-site-import-session';
import type { StaticSiteImportSession } from '@automattic/api-core';

const poll = pollStaticSiteImportSessionUntil( [ 'finished', 'failed' ] );

const session = ( state: string ) => ( { state } ) as StaticSiteImportSession;

const wpError = ( status: number ) =>
	Object.assign( new Error( 'Static site import session was not found.' ), {
		status,
		statusCode: status,
	} );

describe( 'pollStaticSiteImportSessionUntil', () => {
	it( 'polls a move that is still running', () => {
		expect( poll( { state: { data: session( 'queued' ) } } ) ).toBe( 5000 );
	} );

	it.each( [ 'finished', 'failed' ] )( 'stops once the move has %s', ( state ) => {
		expect( poll( { state: { data: session( state ) } } ) ).toBe( false );
	} );

	it( 'stops on a 4xx for a session it has never read', () => {
		expect( poll( { state: { error: wpError( 404 ) } } ) ).toBe( false );
	} );

	it( 'keeps polling a session it has read through a passing 4xx', () => {
		expect(
			poll( {
				state: {
					data: session( 'queued' ),
					error: wpError( 404 ),
					dataUpdatedAt: 1000,
					errorUpdatedAt: 6000,
				},
			} )
		).toBe( 5000 );
	} );

	it( 'stops when a session it has read keeps failing for over a minute', () => {
		expect(
			poll( {
				state: {
					data: session( 'queued' ),
					error: wpError( 404 ),
					dataUpdatedAt: 1000,
					errorUpdatedAt: 62000,
				},
			} )
		).toBe( false );
	} );

	it( 'keeps polling through a 5xx', () => {
		expect( poll( { state: { error: wpError( 503 ) } } ) ).toBe( 5000 );
	} );
} );
