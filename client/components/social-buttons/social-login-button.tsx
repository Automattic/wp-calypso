import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import {
	cloneElement,
	MouseEvent,
	ReactElement,
	ReactNode,
	useCallback,
	useEffect,
	useEffectEvent,
	useRef,
} from 'react';
import { useChatGPTSettingsCallback } from 'calypso/dashboard/account/social-logins/callback';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { useSelector, useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions/record';
import { isFormDisabled as isFormDisabledSelector } from 'calypso/state/login/selectors';
import { getErrorFromHTTPError } from 'calypso/state/login/utils';
import { errorNotice } from 'calypso/state/notices/actions';
import {
	exchangeSocialAuthCode,
	type ExchangeCodeForTokenResponse,
} from './exchange-social-auth-code';
import { getProviderAttempt, observeRedirectReturn } from './mcp-oauth';
import { getRedirectUri, SocialService } from './utils';
import type { McpOAuthAttempt } from 'calypso/lib/login/mcp-oauth-attempt';
import type { AppState } from 'calypso/types';

import '@automattic/components/styles/wp-button-override.scss';
import './style.scss';

export type SocialLoginButtonProps = {
	children?: ReactNode;
	service: SocialService;
	label: string;
	icon: ( props: { isDisabled: boolean } ) => ReactNode;
	responseHandler: ( response: ExchangeCodeForTokenResponse ) => void;
	onClick?: (
		event: MouseEvent< HTMLButtonElement >,
		redirectUri: string,
		attempt?: McpOAuthAttempt | null
	) => void;
	mcpOAuthAttempt?: McpOAuthAttempt | null;
	onError?: () => boolean | void;
	userHasDisconnected?: boolean;
	isLogin: boolean;
	overrideRedirectUri?: string;
	/** Exchange failures whose server message replaces the generic notice. */
	serverMessageErrorCodes?: readonly string[];
};

// A ChatGPT code is single use. Kept outside the component so that a remount (the login form
// coming back after a failed signup, React StrictMode) doesn't exchange it again.
let lastExchangedChatGPTCode: string | null = null;

// Where a ChatGPT sign-in returns: the login callback, and the signup steps from getRedirectUri.
const CHATGPT_CALLBACK_PATHS = [
	/^\/log-in\/chatgpt\/callback(?:\/|$)/,
	/^\/start\/(?:user|user-social|account)(?:\/|$)/,
	/^\/setup\/ai-site-builder\/user(?:\/|$)/,
];

/**
 * Drops the one-time code, state and error from a ChatGPT callback URL once they are handled, so
 * a reload shows a clean page instead of exchanging a spent code. Other parameters stay.
 */
function scrubChatGPTCallback() {
	if ( typeof window === 'undefined' ) {
		return;
	}

	const { pathname, search, hash } = window.location;
	const params = new URLSearchParams( search );
	if (
		params.get( 'service' ) !== 'chatgpt' ||
		! CHATGPT_CALLBACK_PATHS.some( ( path ) => path.test( pathname ) )
	) {
		return;
	}

	const callbackParams = [ 'code', 'state', 'error', 'error_description' ];
	if ( ! callbackParams.some( ( key ) => params.has( key ) ) ) {
		return;
	}

	callbackParams.forEach( ( key ) => params.delete( key ) );
	const query = params.toString();
	const url = pathname + ( query ? `?${ query }` : '' ) + hash;
	const historyState = window.history.state;
	window.history.replaceState(
		historyState?.path ? { ...historyState, path: url } : historyState,
		'',
		url
	);
}

// This common component was extracted from ./github.tsx, so check that file's history if you need to.
export const SocialLoginButton = ( {
	children,
	service,
	label,
	icon,
	responseHandler,
	onClick,
	onError,
	userHasDisconnected,
	isLogin,
	mcpOAuthAttempt,
	overrideRedirectUri,
	serverMessageErrorCodes,
}: SocialLoginButtonProps ) => {
	const translate = useTranslate();
	const redirectUri = useSelector(
		( state: AppState ) => overrideRedirectUri || getRedirectUri( service, state, isLogin )
	);
	const settingsCallback = useChatGPTSettingsCallback(
		service === 'chatgpt' && !! overrideRedirectUri
	);
	const initialQuery = useSelector( ( state: AppState ) => state.route?.query?.initial );
	const currentQuery = useSelector( ( state: AppState ) => state.route?.query?.current );
	const attempt = getProviderAttempt( currentQuery, {
		isLogin,
		mcpOAuthAttempt,
		overrideRedirectUri,
	} );
	// The signup router can replace the initial URL before the button mounts.
	// A later login route, by contrast, must never inherit an old callback.
	const observeReturn = useEffectEvent( ( result: 'returned' | 'failure' ) =>
		observeRedirectReturn(
			initialQuery,
			isLogin && currentQuery !== initialQuery ? null : attempt,
			service,
			result,
			isLogin
		)
	);
	const {
		code,
		service: requestService,
		state: requestState,
	} = settingsCallback ? { ...settingsCallback, service: 'chatgpt' } : ( initialQuery ?? {} );

	const authError = useSelector( ( state: AppState ) => {
		if ( settingsCallback ) {
			return settingsCallback.error;
		}
		const path = state?.route?.path?.current;
		const { initial, current } = state?.route?.query ?? {};
		const initialError = initial?.error;
		const currentError = current?.error;

		// Sign-up flow is losing the error query param when redirecting to `/start/user-social`
		// because of that, we are returning the initial query param error.
		if ( path?.includes( '/start/user-social' ) ) {
			return initialError;
		}

		return currentError;
	} );

	const isDisabled = useSelector( isFormDisabledSelector );
	const dispatch = useDispatch();
	const errorRef = useRef< EventTarget | null >( null );

	const handleError = useCallback( () => {
		dispatch(
			errorNotice(
				translate(
					'Something went wrong when trying to connect with %(service)s. Please try again.',
					{
						args: { service: label },
						comment:
							'%(service)s is the name of a third-party authentication provider, e.g. "Google", "Facebook", "Apple" ...',
					}
				)
			)
		);
	}, [ dispatch, translate, label ] );

	const exchangeCodeForToken = useCallback(
		async ( auth_code: string, auth_state: string, callbackAttempt: McpOAuthAttempt | null ) => {
			const method = service === 'paypal' ? 'other' : service;
			let socialInfo;
			try {
				socialInfo = await exchangeSocialAuthCode( service, auth_code, auth_state );
			} catch ( httpError ) {
				recordMcpOAuthStep( callbackAttempt, {
					step: 'exchange',
					result: 'failure',
					method,
					reason: 'exchange_failed',
				} );
				const { code: error_code, message } = getErrorFromHTTPError( httpError as object );

				if ( error_code ) {
					dispatch(
						recordTracksEvent( 'calypso_social_button_auth_code_exchange_failure', {
							social_account_type: service,
							// TODO
							//starting_point: this.props.startingPoint,
							error_code,
						} )
					);
				}

				if ( onError?.() ) {
					return;
				}

				if (
					error_code &&
					serverMessageErrorCodes?.includes( error_code ) &&
					typeof message === 'string' &&
					message
				) {
					dispatch( errorNotice( message ) );
				} else {
					handleError();
				}
				return;
			}

			recordMcpOAuthStep( callbackAttempt, { step: 'exchange', result: 'success', method } );
			dispatch(
				recordTracksEvent( 'calypso_social_button_auth_code_exchange_success', {
					social_account_type: service,
					// TODO
					//starting_point: this.props.startingPoint,
				} )
			);
			responseHandler( socialInfo );
		},
		[ dispatch, handleError, onError, service, responseHandler, serverMessageErrorCodes ]
	);

	const stripQueryString = ( url: string ) => {
		const urlParts = url.split( '?' );
		return urlParts[ 0 ];
	};

	// Read inside the exchange effect without joining its dependencies, so other services keep
	// exchanging exactly when they did before.
	const chatGPTCallbackRef = useRef( { authError, onError, handleError } );
	chatGPTCallbackRef.current = { authError, onError, handleError };

	useEffect( () => {
		if ( ! code || requestService !== service || userHasDisconnected ) {
			return;
		}

		// A callback with an error, or without the signed state, is not exchanged at all.
		if ( service === 'chatgpt' ) {
			if ( lastExchangedChatGPTCode === code ) {
				return;
			}
			lastExchangedChatGPTCode = code;

			const callback = chatGPTCallbackRef.current;
			scrubChatGPTCallback();

			if ( callback.authError ) {
				return;
			}

			if ( ! requestState ) {
				observeReturn( 'failure' );
				if ( ! callback.onError?.() ) {
					callback.handleError();
				}
				return;
			}
		}

		exchangeCodeForToken( code, requestState, observeReturn( 'returned' ) );
	}, [ code, requestState, requestService, service, userHasDisconnected, exchangeCodeForToken ] );

	useEffect( () => {
		if ( requestService === service && authError ) {
			if ( service === 'chatgpt' ) {
				scrubChatGPTCallback();
			}
			observeReturn( 'failure' );
			if ( onError?.() ) {
				return;
			}
			handleError();
		}
	}, [ authError, requestService, service, handleError, onError ] );

	const handleClick = ( e: MouseEvent< HTMLButtonElement > ) => {
		errorRef.current = e.currentTarget;
		e.preventDefault();
		onClick?.( e, stripQueryString( redirectUri ), attempt );
	};

	const eventHandlers = {
		onClick: handleClick,
	};

	let customButton = null;
	if ( children ) {
		const childProps = {
			className: clsx( { disabled: isDisabled } ),
			...eventHandlers,
		};

		customButton = cloneElement( children as ReactElement, childProps );
	}

	return (
		<>
			{ customButton ? (
				customButton
			) : (
				<Button
					className="a8c-components-wp-button social-buttons__button"
					disabled={ isDisabled }
					data-social-service={ service }
					{ ...( service === 'chatgpt' && { 'data-oai-siwc-button': '' } ) }
					{ ...eventHandlers }
					variant="secondary"
					__next40pxDefaultSize
				>
					{ icon( { isDisabled } ) }

					<span className="social-buttons__service-name">
						{ translate( 'Continue with %(service)s', {
							args: { service: label },
							comment:
								'%(service)s is the name of a third-party authentication provider, e.g. "Google", "Facebook", "Apple" ...',
						} ) }
					</span>
				</Button>
			) }
		</>
	);
};

export default SocialLoginButton;
