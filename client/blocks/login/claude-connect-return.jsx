import { browserLocation } from '@automattic/calypso-url';
import { Card } from '@automattic/components';
import { Button, Spinner } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { exchangeSocialAuthCode } from 'calypso/components/social-buttons/exchange-social-auth-code';
import { keepRedirectInBrowser } from 'calypso/lib/login/keep-redirect-in-browser';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { useLoginContext } from 'calypso/login/login-context';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { connectSocialUser } from 'calypso/state/login/actions';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import { clearStoredClaudeConnectorRedirect } from './utils/claude-connector';
import {
	awaitClaudeConnectReturn,
	clearPendingClaudeConnect,
} from './utils/pending-claude-connect';

import './login-form.scss';
import './social-connect-prompt.scss';

function recordStep( currentQuery, event ) {
	recordMcpOAuthStep( getMcpOAuthLoginAttempt( currentQuery ), {
		method: 'claude',
		path: 'linking',
		...event,
	} );
}

/**
 * The return from Claude after logging in to an existing account (see
 * `utils/pending-claude-connect`): connects Claude to that account, then goes where the login was
 * headed. The person is logged in either way, so a failure never blocks them.
 */
export default function ClaudeConnectReturn( { code, state, redirectTo, startUrl } ) {
	const translate = useTranslate();
	const dispatch = useDispatch();
	const { setHeaders } = useLoginContext();
	const currentQuery = useSelector( getCurrentQueryArguments );
	// Claude sends no code back with an error, such as after a cancel.
	const [ hasFailed, setHasFailed ] = useState( ! code );
	const hasStarted = useRef( false );

	useEffect( () => {
		setHeaders?.(
			hasFailed
				? {
						heading: translate( 'Claude isn’t connected yet' ),
						subHeading: translate(
							'You’re logged in to WordPress.com, but we couldn’t connect your Claude account.'
						),
					}
				: { heading: translate( 'Connect your Claude account' ) }
		);
	}, [ hasFailed, setHeaders, translate ] );

	useEffect( () => {
		if ( ! code ) {
			recordStep( currentQuery, { step: 'provider_return', result: 'failure' } );
		}
	}, [ code, currentQuery ] );

	useEffect( () => {
		if ( hasFailed ) {
			recordStep( currentQuery, { step: 'link_choice', result: 'shown' } );
		}
	}, [ currentQuery, hasFailed ] );

	useEffect( () => {
		// The code works once.
		if ( ! code || hasStarted.current ) {
			return;
		}
		hasStarted.current = true;
		recordStep( currentQuery, { step: 'provider_return', result: 'returned' } );

		const connect = async () => {
			let hasExchanged = false;
			try {
				const socialInfo = await exchangeSocialAuthCode( 'claude', code, state );
				hasExchanged = true;
				recordStep( currentQuery, { step: 'exchange', result: 'success' } );
				recordStep( currentQuery, { step: 'link', result: 'started' } );
				await dispatch( connectSocialUser( socialInfo, redirectTo ) );
			} catch ( error ) {
				dispatch(
					recordTracksEvent( 'calypso_login_social_connect_failure', {
						social_account_type: 'claude',
						error_code: error?.code,
						is_after_login: true,
					} )
				);
				recordStep(
					currentQuery,
					hasExchanged
						? { step: 'link', result: 'failure', reason: 'link_failed' }
						: { step: 'exchange', result: 'failure', reason: 'exchange_failed' }
				);
				setHasFailed( true );
				return;
			}

			dispatch(
				recordTracksEvent( 'calypso_login_social_connect_success', {
					social_account_type: 'claude',
					is_after_login: true,
				} )
			);
			recordStep( currentQuery, { step: 'link', result: 'success' } );
			leave( redirectTo );
		};

		connect();
	}, [ code, currentQuery, dispatch, redirectTo, state ] );

	if ( ! hasFailed ) {
		return (
			<Card className="login__social-connect-prompt">
				<div className="login__social-connect-prompt-loader" role="status" aria-live="polite">
					<Spinner />
					<span>
						{ translate( 'Connecting your %(service)s account…', { args: { service: 'Claude' } } ) }
					</span>
				</div>
			</Card>
		);
	}

	const tryAgain = ( event ) => {
		event.preventDefault();
		dispatch(
			recordTracksEvent( 'calypso_login_social_connect_retry_click', {
				social_account_type: 'claude',
			} )
		);
		recordStep( currentQuery, { step: 'link_choice', result: 'selected' } );
		recordStep( currentQuery, { step: 'provider_handoff', result: 'started', entry: 'manual' } );
		awaitClaudeConnectReturn( redirectTo );
		browserLocation.assign( startUrl );
	};

	const continueWithoutConnecting = () => {
		dispatch(
			recordTracksEvent( 'calypso_login_social_connect_skip_click', {
				social_account_type: 'claude',
			} )
		);
		recordStep( currentQuery, { step: 'link_choice', result: 'cancel' } );
		leave( redirectTo );
	};

	return (
		<form className="login__social-link-confirm is-social-first" onSubmit={ tryAgain }>
			<Card className="login__form">
				<div className="login__form-action">
					<Button variant="primary" type="submit" __next40pxDefaultSize>
						{ translate( 'Try again' ) }
					</Button>
					<Button variant="secondary" onClick={ continueWithoutConnecting } __next40pxDefaultSize>
						{ translate( 'Continue without connecting' ) }
					</Button>
				</div>
			</Card>
		</form>
	);
}

function leave( redirectTo ) {
	clearPendingClaudeConnect();
	clearStoredClaudeConnectorRedirect();
	browserLocation.assign( keepRedirectInBrowser( redirectTo || '/home' ) );
}
