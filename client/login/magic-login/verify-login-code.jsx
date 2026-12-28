import page from '@automattic/calypso-router';
import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { useState, useEffect, useEffectEvent, useRef, createRef } from 'react';
import { connect } from 'react-redux';
import { getDefaultTwoFactorAuthType } from 'calypso/blocks/login/two-factor-authentication/get-default-two-factor-auth-type';
import { useBlackboxProtection } from 'calypso/blocks/login/use-blackbox-protection';
import FormTextInput from 'calypso/components/forms/form-text-input';
import LoggedOutForm from 'calypso/components/logged-out-form';
import { keepRedirectInBrowser } from 'calypso/lib/login/keep-redirect-in-browser';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { navigate } from 'calypso/lib/navigate';
import { login } from 'calypso/lib/paths';
import { isWebAuthnSupported } from 'calypso/lib/webauthn';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import OneLoginFooter from 'calypso/login/wp-login/components/one-login-footer';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { rebootAfterLogin } from 'calypso/state/login/actions';
import { fetchMagicLoginAuthenticate } from 'calypso/state/login/magic-login/actions';
import {
	getRedirectToOriginal,
	getRedirectToSanitized,
	getSocialAccountIsLinking,
	getTwoFactorNotificationSent,
	getTwoFactorSupportedAuthTypes,
	isTwoFactorEnabled,
} from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getMagicLoginAuthSuccessData from 'calypso/state/selectors/get-magic-login-auth-success-data';
import getMagicLoginRequestAuthError from 'calypso/state/selectors/get-magic-login-request-auth-error';
import getMagicLoginRequestedAuthSuccessfully from 'calypso/state/selectors/get-magic-login-requested-auth-successfully';
import isFetchingMagicLoginAuth from 'calypso/state/selectors/is-fetching-magic-login-auth';
import { useLoginContext } from '../login-context';

const CODE_LENGTH = 6;

const VerifyLoginCode = ( {
	isValidating,
	isAuthenticated,
	authError,
	publicToken,
	usernameOrEmail,
	authSuccessData,
	fetchMagicLoginAuthenticate: authenticate,
	redirectTo,
	redirectToSanitized,
	twoFactorEnabled,
	twoFactorNotificationSent,
	twoFactorSupportedAuthTypes,
	translate,
	locale,
	onResendEmail,
	isNewAccount,
	onAuthenticated,
	onUseDifferentAccount,
	currentQuery,
	isLinking,
	mcpOAuthPath = isLinking ? 'linking' : undefined,
} ) => {
	const { challenge, getSessionId, isSubmitBlocked } = useBlackboxProtection( {
		feature: 'blackbox-signup',
		flow: 'signup',
		suspended: ! isNewAccount,
		resetOnError: authError,
	} );
	// Create an array of 6 empty strings for our verification code
	const [ codeCharacters, setCodeCharacters ] = useState( Array( CODE_LENGTH ).fill( '' ) );
	const [ isRedirecting, setIsRedirecting ] = useState( false );
	const [ showError, setShowError ] = useState( false );
	const [ isCollectingSession, setIsCollectingSession ] = useState( false );
	const isCollectingSessionRef = useRef( false );
	const dispatch = useDispatch();
	const { setHeaders } = useLoginContext();
	const hasHandledAuthenticationRef = useRef( false );
	// The login that the code was checked for, which the page may leave before the answer.
	const mcpOAuthAttemptRef = useRef( null );

	// Create refs for each input field to manage focus
	const inputRefs = useRef( Array.from( { length: CODE_LENGTH }, () => createRef() ) );

	useEffect( () => {
		// A login without a valid redirect URL comes back with no `authSuccessData`.
		if ( isAuthenticated ) {
			setIsRedirecting( true );

			// The caller takes over what happens next, second factor included, and stays in the
			// app so state such as a pending social account link survives.
			if ( onAuthenticated ) {
				if ( ! hasHandledAuthenticationRef.current ) {
					hasHandledAuthenticationRef.current = true;
					onAuthenticated( mcpOAuthAttemptRef.current );
				}
				return;
			}

			// The code only proves the email address; a two-step account still needs its second factor.
			if ( twoFactorEnabled ) {
				page(
					login( {
						isJetpack: true,
						locale,
						twoFactorAuthType: getDefaultTwoFactorAuthType( {
							supportedAuthTypes: twoFactorSupportedAuthTypes,
							notificationSent: twoFactorNotificationSent,
							isWebAuthnSupportedByBrowser: isWebAuthnSupported(),
						} ),
						redirectTo: redirectToSanitized ?? undefined,
					} )
				);
				return;
			}

			const redirectUrl = authSuccessData?.redirect_to;

			if ( redirectUrl ) {
				navigate( keepRedirectInBrowser( redirectUrl ) );
			} else {
				// Fall back to rebootAfterLogin which handles the default redirect to '/' and other edge cases
				dispatch( rebootAfterLogin( { magic_login: 1 } ) );
			}
		}
	}, [
		dispatch,
		isAuthenticated,
		authSuccessData,
		locale,
		onAuthenticated,
		redirectToSanitized,
		twoFactorEnabled,
		twoFactorNotificationSent,
		twoFactorSupportedAuthTypes,
	] );

	useEffect( () => {
		setHeaders?.( {
			heading: translate( 'Check your email for a code' ),
			subHeading: translate( 'Enter the code sent to your email {{strong}}%(email)s{{/strong}}', {
				args: {
					email: usernameOrEmail,
				},
				components: {
					strong: <strong />,
				},
			} ),
		} );
	}, [ setHeaders, translate, usernameOrEmail ] );

	// Focus first input on page load for an easy input
	useEffect( () => {
		inputRefs?.current[ 0 ]?.current?.focus();
	}, [] );

	// Reads the path without depending on it, so a link that ends doesn't count the form again.
	const recordCodeRequired = useEffectEvent( ( query ) =>
		recordMcpOAuthStep( getMcpOAuthLoginAttempt( query ), {
			step: 'email_verify',
			result: 'required',
			method: 'email_code',
			path: mcpOAuthPath,
		} )
	);

	useEffect( () => {
		recordCodeRequired( currentQuery );
	}, [ currentQuery ] );

	// Update local error state when authError changes
	useEffect( () => {
		if ( authError ) {
			setShowError( true );
		}
	}, [ authError ] );

	// Focus the last input when an auth error is detected
	useEffect( () => {
		if ( authError && inputRefs?.current[ CODE_LENGTH - 1 ]?.current ) {
			// Focus the last input when error occurs
			inputRefs.current[ CODE_LENGTH - 1 ]?.current.focus();
		}
	}, [ authError ] );

	// Get the combined verification code from all inputs
	const getVerificationCode = () => codeCharacters.join( '' );

	// Handle changes to any individual input
	const onCodeCharacterChange = ( index, value ) => {
		// Clear error display when user starts editing
		setShowError( false );

		// Only allow a single character per input and no spaces
		if ( value.length > 1 ) {
			value = value.charAt( 0 );
		}

		// Skip spaces
		if ( value === ' ' ) {
			return;
		}

		// Update the code array
		const newCodeCharacters = [ ...codeCharacters ];
		newCodeCharacters[ index ] = value;
		setCodeCharacters( newCodeCharacters );

		// Auto-focus next input if the current one has a value
		if ( value && index < CODE_LENGTH - 1 ) {
			inputRefs.current[ index + 1 ].current.focus();
		}
	};

	// Handle keyboard navigation between inputs
	const onKeyDown = ( index, event ) => {
		const { key } = event;

		// Handle Backspace - move to previous input when current is empty
		if ( key === 'Backspace' && ! codeCharacters[ index ] && index > 0 ) {
			inputRefs.current[ index - 1 ].current.focus();
		}
	};

	// Handle paste event to fill multiple inputs
	const onPaste = ( index, event ) => {
		event.preventDefault();

		// Clear error display when user pastes new code
		setShowError( false );

		const pastedText = event.clipboardData.getData( 'text' ).trim();
		if ( ! pastedText ) {
			return;
		}

		// Remove spaces from pasted text
		const filteredText = pastedText.replace( /\s/g, '' );
		if ( ! filteredText ) {
			return;
		}

		// Fill as many inputs as possible with the pasted text
		const newCodeCharacters = [ ...codeCharacters ];

		for ( let i = 0; i < Math.min( CODE_LENGTH - index, filteredText.length ); i++ ) {
			newCodeCharacters[ index + i ] = filteredText.charAt( i );
		}

		setCodeCharacters( newCodeCharacters );

		// Focus the next unfilled input or the last input if all are filled
		const nextIndex = Math.min( index + filteredText.length, CODE_LENGTH - 1 );
		inputRefs.current[ nextIndex ].current.focus();
	};

	const onSubmit = async ( event ) => {
		event.preventDefault();

		if ( isSubmitBlocked || isCollectingSessionRef.current ) {
			return;
		}

		const verificationCode = getVerificationCode();
		if ( ! verificationCode || verificationCode.length !== CODE_LENGTH || ! publicToken ) {
			return;
		}

		// Track magic code verification attempt
		dispatch(
			recordTracksEvent( 'calypso_login_magic_code_submit', {
				code_length: verificationCode.length,
			} )
		);

		// Format: publicToken:code
		const loginToken = `${ publicToken }:${ btoa( verificationCode ) }`;
		const shouldCollect = !! isNewAccount;
		if ( shouldCollect ) {
			isCollectingSessionRef.current = true;
			setIsCollectingSession( true );
		}
		try {
			const blackboxSessionId = await getSessionId();
			if ( blackboxSessionId === null ) {
				return;
			}
			mcpOAuthAttemptRef.current = getMcpOAuthLoginAttempt( currentQuery );
			authenticate( loginToken, redirectTo, null, true, blackboxSessionId, null, mcpOAuthPath );
		} finally {
			if ( shouldCollect ) {
				isCollectingSessionRef.current = false;
				setIsCollectingSession( false );
			}
		}
	};

	const handleResendEmail = () => {
		// Reset all form states when resending email
		setCodeCharacters( Array( CODE_LENGTH ).fill( '' ) );
		setShowError( false );

		// Focus the first input field
		inputRefs?.current[ 0 ]?.current?.focus();

		// Call the parent's resend function
		onResendEmail();
	};

	const isSubmittingCode = isCollectingSession || isValidating || isRedirecting;
	// A challenge raised by this submit's collect holds the request, so stop spinning while it is up.
	const isButtonBusy = isSubmittingCode && ! isSubmitBlocked;
	const canSubmit =
		getVerificationCode().length === CODE_LENGTH &&
		! isSubmittingCode &&
		! showError &&
		! isSubmitBlocked;

	return (
		<>
			<div className="magic-login__successfully-jetpack">
				<div className="magic-login__form">
					<LoggedOutForm
						className={ clsx( 'magic-login__verify-code-form', {
							'magic-login__verify-code-form--error': showError,
						} ) }
						onSubmit={ onSubmit }
					>
						<div className="magic-login__verify-code-field-container">
							{ Array.from( { length: CODE_LENGTH } ).map( ( _, index ) => (
								<FormTextInput
									key={ index }
									ref={ inputRefs.current[ index ] }
									autoCapitalize="off"
									className="magic-login__verify-code-character-field"
									disabled={ isSubmittingCode }
									maxLength={ 1 }
									value={ codeCharacters[ index ] }
									onChange={ ( event ) => onCodeCharacterChange( index, event.target.value ) }
									onKeyDown={ ( event ) => onKeyDown( index, event ) }
									onPaste={ ( event ) => onPaste( index, event ) }
									aria-label={ translate( 'Verification code character %(position)s of %(total)s', {
										args: {
											position: index + 1,
											total: CODE_LENGTH,
										},
									} ) }
								/>
							) ) }
						</div>

						{ showError && (
							<div className="magic-login__verify-code-error-message">
								{ translate( "Oops, that's the wrong code. Please verify or resend the email." ) }
							</div>
						) }

						{ challenge }

						<div className="magic-login__form-action">
							<Button
								variant="primary"
								disabled={ ! canSubmit }
								isBusy={ isButtonBusy }
								type="submit"
								__next40pxDefaultSize
							>
								{ isButtonBusy ? translate( 'Verifying code…' ) : translate( 'Verify code' ) }
							</Button>
						</div>
					</LoggedOutForm>
				</div>
			</div>

			<OneLoginFooter>
				<p className="one-login__footer-text">
					{ translate(
						"Didn't get the code? Check your spam folder, or {{button}}resend the email{{/button}}. Wrong email or account? {{link}}Use a different account{{/link}}.",
						{
							components: {
								button: (
									<Button
										className="one-login__footer-link"
										variant="link"
										onClick={ handleResendEmail }
										disabled={ isRedirecting || isCollectingSession }
									/>
								),
								link: onUseDifferentAccount ? (
									<Button
										className="one-login__footer-link"
										variant="link"
										onClick={ onUseDifferentAccount }
										disabled={ isRedirecting }
									/>
								) : (
									<a className="one-login__footer-link" href="/log-in/jetpack" />
								),
							},
						}
					) }
				</p>
			</OneLoginFooter>
		</>
	);
};

const mapState = ( state, ownProps ) => ( {
	isValidating: isFetchingMagicLoginAuth( state ),
	isAuthenticated: getMagicLoginRequestedAuthSuccessfully( state ),
	authError: getMagicLoginRequestAuthError( state ),
	redirectTo: ownProps.redirectTo ?? getRedirectToOriginal( state ),
	redirectToSanitized: getRedirectToSanitized( state ),
	twoFactorEnabled: isTwoFactorEnabled( state ),
	twoFactorNotificationSent: getTwoFactorNotificationSent( state ),
	twoFactorSupportedAuthTypes: getTwoFactorSupportedAuthTypes( state ),
	authSuccessData: getMagicLoginAuthSuccessData( state ),
	currentQuery: getCurrentQueryArguments( state ),
	isLinking: getSocialAccountIsLinking( state ),
} );

const mapDispatch = {
	fetchMagicLoginAuthenticate,
	recordTracksEvent,
};

export default connect( mapState, mapDispatch )( localize( VerifyLoginCode ) );
