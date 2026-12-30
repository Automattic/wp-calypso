import { useRouterState } from '@tanstack/react-router';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect } from 'react';
import { useAuth } from '../auth';
import { takeImmediateLogin } from './capture-immediate-login';

const normalizeEmail = ( email: string ) => email.trim().toLowerCase();

/** Rendered in `app/root`: tells the user an immediate-login link logged them in, once the router is idle. */
export function ImmediateLoginMessage() {
	const { user } = useAuth();
	const { createSuccessNotice } = useDispatch( noticesStore );
	const isRouterIdle = useRouterState( { select: ( state ) => state.status === 'idle' } );

	useEffect( () => {
		if ( ! isRouterIdle ) {
			return;
		}
		const login = takeImmediateLogin();
		// An OAuth dashboard can run as another account than the one the link logged in.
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
