import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useAuth } from '../auth';
import { useConsumeSearchParams } from '../hooks/use-consume-search-params';

// The params wpcom's immediate-login endpoint adds to the landing URL.
const IMMEDIATE_LOGIN_PARAMS = [
	'immediate_login_attempt',
	'immediate_login_success',
	'login_reason',
	'login_email',
	'login_locale',
] as const;

/**
 * Rendered in the app shell (`app/root`) so an email's immediate-login link can land on any
 * page. Tells the user the link logged them in, and removes its params from the URL.
 */
export function ImmediateLoginMessage() {
	const { user } = useAuth();
	const { createSuccessNotice } = useDispatch( noticesStore );

	useConsumeSearchParams( IMMEDIATE_LOGIN_PARAMS, {
		when: ( params ) => Boolean( params.immediate_login_attempt ),
		onConsume: ( params ) => {
			// A failed attempt only has its params removed, as in classic Calypso.
			if ( params.immediate_login_success !== '1' ) {
				return;
			}
			// Same text as classic Calypso's `createImmediateLoginMessage()`, which needs `i18n-calypso`.
			createSuccessNotice(
				sprintf(
					/* translators: %(email)s is the email address of the logged-in user. */
					__( "You're logged in as %(email)s." ),
					{ email: user.email }
				),
				{ type: 'snackbar' }
			);
		},
	} );

	return null;
}
