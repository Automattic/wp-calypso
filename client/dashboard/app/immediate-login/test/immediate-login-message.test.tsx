/**
 * @vitest-environment jsdom
 */
import { waitFor } from '@testing-library/react';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { render } from '../../../test-utils';
import { ImmediateLoginMessage } from '../immediate-login-message';

const PARAMS = 'login_reason=jetmon-site-down&login_email=a%40b.com&login_locale=en';

function getNoticeTexts() {
	return select( noticesStore )
		.getNotices()
		.map( ( { content } ) => content );
}

afterEach( () => {
	dispatch( noticesStore ).removeAllNotices( 'snackbar' );
} );

describe( '<ImmediateLoginMessage>', () => {
	test.each( [
		[
			'tells the user they are logged in',
			'immediate_login_attempt=1&immediate_login_success=1',
			[ "You're logged in as test@example.com." ],
		],
		[ 'stays quiet when the attempt failed', 'immediate_login_attempt=1', [] ],
	] )( '%s, then removes the params', async ( _name, attemptParams, notices ) => {
		window.history.replaceState( null, '', `/sites?page=2&${ attemptParams }&${ PARAMS }` );
		render( <ImmediateLoginMessage /> );

		await waitFor( () => expect( window.location.search ).toBe( '?page=2' ) );
		expect( getNoticeTexts() ).toEqual( notices );
	} );

	test( 'leaves the URL alone without an attempt', async () => {
		window.history.replaceState( null, '', '/sites?page=2&login_email=a%40b.com' );
		render( <ImmediateLoginMessage /> );

		await new Promise( ( resolve ) => setTimeout( resolve, 50 ) );
		expect( window.location.search ).toBe( '?page=2&login_email=a%40b.com' );
		expect( getNoticeTexts() ).toEqual( [] );
	} );
} );
