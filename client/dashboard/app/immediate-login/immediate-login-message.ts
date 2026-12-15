import { useRouterState } from '@tanstack/react-router';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect } from 'react';
import { useAuth } from '../auth';
import { takeImmediateLogin } from './capture-immediate-login';

const normalizeEmail = ( email: string ) => email.trim().toLowerCase();

/**
 * Rendered in the app shell (`app/root`) so an email's immediate-login link can land on any
 * page. Tells the user the link logged them in, once the router has settled on the page.
 */
export function ImmediateLoginMessage() {
	const { user } = useAuth();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const isRouterIdle = useRouterState( { select: ( state ) => state.status === 'idle' } );

	useEffect( () => {
		if ( ! isRouterIdle ) {
			return;
		}
		const login = takeImmediateLogin();
		// A failed attempt only has its params removed, as in classic Calypso. An OAuth dashboard
		// can run as another account than the one the link logged in, which gets no notice.
		if ( ! login?.isSuccess || normalizeEmail( login.email ) !== normalizeEmail( user.email ) ) {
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
	}, [ isRouterIdle, user.email, createSuccessNotice ] );

	return null;
}
