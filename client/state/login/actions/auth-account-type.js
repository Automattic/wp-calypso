import { translate } from 'i18n-calypso';
import {
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST,
	LOGIN_AUTH_ACCOUNT_TYPE_REQUESTING,
	LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_FAILURE,
	LOGIN_AUTH_ACCOUNT_TYPE_RESET,
} from 'calypso/state/action-types';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { isFormDisabled } from 'calypso/state/login/selectors';
import 'calypso/state/data-layer/wpcom/users/auth-options';

import 'calypso/state/login/init';

// Module scope so it outlives a remounted form: verifying a session consumes it, and the
// guarded reset after a lookup can be skipped when the form's surface changes mid-request.
let lastLookupSessionId;

/**
 * Retrieves the type of authentication of the account (regular, passwordless ...) of the specified user.
 * @param  {string}   usernameOrEmail Identifier of the user
 * @param  {Object} blackbox Blackbox protection helpers for the login form.
 * @returns {Function}                 A thunk that can be dispatched
 */
export const getAuthAccountType = ( usernameOrEmail, blackbox ) => async ( dispatch, getState ) => {
	if ( isFormDisabled( getState() ) ) {
		return;
	}

	dispatch( recordTracksEvent( 'calypso_login_block_login_form_get_auth_type' ) );

	dispatch( {
		type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST,
		usernameOrEmail,
	} );

	if ( usernameOrEmail === '' ) {
		const error = {
			code: 'empty_username',
			message: translate( 'Please enter a username or email address.' ),
			field: 'usernameOrEmail',
		};

		dispatch(
			recordTracksEvent( 'calypso_login_block_login_form_get_auth_type_failure', {
				error_code: error.code,
				error_message: error.message,
			} )
		);

		setTimeout( () => {
			dispatch( {
				type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_FAILURE,
				error,
			} );
		}, 0 );

		return;
	}

	let blackboxSessionId = await blackbox.getSessionId();
	if ( blackboxSessionId && blackboxSessionId === lastLookupSessionId ) {
		blackbox.reset( blackboxSessionId );
		blackboxSessionId = await blackbox.getSessionId();
	}
	if ( blackboxSessionId === null ) {
		dispatch( { type: LOGIN_AUTH_ACCOUNT_TYPE_REQUEST_FAILURE, error: null } );
		return;
	}

	if ( blackboxSessionId ) {
		lastLookupSessionId = blackboxSessionId;
	}

	dispatch( {
		type: LOGIN_AUTH_ACCOUNT_TYPE_REQUESTING,
		usernameOrEmail,
		blackboxSessionId,
		...( blackboxSessionId && { onComplete: () => blackbox.reset( blackboxSessionId ) } ),
	} );
};

/**
 * Resets the type of authentication of the account of the current user.
 * @returns {Object} An action that can be dispatched
 */
export const resetAuthAccountType = () => ( {
	type: LOGIN_AUTH_ACCOUNT_TYPE_RESET,
} );
