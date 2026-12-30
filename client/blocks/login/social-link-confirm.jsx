import { Card, FormInputValidation, FormLabel } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useState } from 'react';
import { connect } from 'react-redux';
import FormPasswordInput from 'calypso/components/forms/form-password-input';
import FormTextInput from 'calypso/components/forms/form-text-input';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import VerifyLoginCode from 'calypso/login/magic-login/verify-login-code';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import { resetMagicLoginRequestForm } from 'calypso/state/login/magic-login/actions';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getMagicLoginPublicToken from 'calypso/state/selectors/get-magic-login-public-token';
import getMagicLoginRequestEmailError from 'calypso/state/selectors/get-magic-login-request-email-error';
import isFetchingMagicLoginEmail from 'calypso/state/selectors/is-fetching-magic-login-email';
import { getSocialServiceLabel } from './utils/focused-social-linking';

/**
 * Proves ownership of an existing account before a social identity (e.g. Claude) is connected to
 * it: a code sent to the account's email, or its password. The page heading carries the
 * explanation; see `getHeaderText` and `getHeadingSubText`.
 */
export const SocialLinkConfirm = ( {
	currentQuery,
	service,
	email,
	redirectTo,
	canUsePassword,
	password,
	passwordError,
	isPasswordFormDisabled,
	isPasswordSubmitBlocked,
	challenge,
	onPasswordChange,
	onPasswordSubmit,
	onCodeVerified,
	onUseDifferentAccount,
	socialButtons,
	isSendingCode,
	publicToken,
	sendCodeError,
	sendEmailLogin: sendEmail,
	resetMagicLoginRequestForm: resetMagicLoginRequest,
	recordTracksEvent: recordEvent,
} ) => {
	const translate = useTranslate();
	const [ isPasswordMode, setIsPasswordMode ] = useState( false );
	const [ hasRequestedCode, setHasRequestedCode ] = useState( false );

	// Drop a code token left over from an earlier request so it can't skip the send.
	useEffect( () => {
		resetMagicLoginRequest();
	}, [ resetMagicLoginRequest ] );

	useEffect( () => {
		if ( isPasswordMode ) {
			recordMcpOAuthStep( getMcpOAuthLoginAttempt( currentQuery ), {
				step: 'password',
				result: 'required',
				method: 'password',
				entry: 'manual',
				path: 'linking',
			} );
		}
	}, [ currentQuery, isPasswordMode ] );

	const selectMethod = ( method, attempt ) => {
		recordMcpOAuthStep( attempt, {
			step: 'method_selected',
			result: 'selected',
			method,
			entry: 'manual',
			path: 'linking',
		} );
	};

	const sendCode = ( { isResend = false } = {} ) => {
		const attempt = getMcpOAuthLoginAttempt( currentQuery );
		if ( ! isResend ) {
			selectMethod( 'email_code', attempt );
		}
		recordEvent( 'calypso_login_social_link_send_code', {
			social_account_type: service,
			origin: 'social-link',
			is_resend: isResend,
		} );
		setHasRequestedCode( true );
		sendEmail( email, {
			redirectTo,
			requestLoginEmailFormFlow: true,
			tokenType: 'code',
			...( attempt && { mcpOAuth: { attempt, entry: 'manual', path: 'linking' } } ),
		} );
	};

	const showPasswordForm = ( event ) => {
		event.preventDefault();
		selectMethod( 'password', getMcpOAuthLoginAttempt( currentQuery ) );
		recordEvent( 'calypso_login_social_link_use_password', { social_account_type: service } );
		setIsPasswordMode( true );
	};

	const showCodeOption = ( event ) => {
		event.preventDefault();
		recordEvent( 'calypso_login_social_link_use_code', { social_account_type: service } );
		setIsPasswordMode( false );
	};

	const useDifferentAccount = ( event ) => {
		event?.preventDefault?.();
		recordEvent( 'calypso_login_social_link_use_different_account', {
			social_account_type: service,
			origin: 'social-link',
		} );
		onUseDifferentAccount();
	};

	const onSubmit = ( event ) => {
		if ( isPasswordMode ) {
			onPasswordSubmit( event );
			return;
		}

		event.preventDefault();
		if ( ! isSendingCode ) {
			sendCode();
		}
	};

	// The token stays through a resend, so the code form stays up while a new email goes out.
	if ( hasRequestedCode && publicToken ) {
		return (
			<div className="login__social-link-confirm is-code-step">
				<VerifyLoginCode
					publicToken={ publicToken }
					usernameOrEmail={ email }
					redirectTo={ redirectTo }
					isNewAccount={ false }
					onResendEmail={ () => sendCode( { isResend: true } ) }
					onAuthenticated={ onCodeVerified }
					onUseDifferentAccount={ useDifferentAccount }
				/>
			</div>
		);
	}

	const serviceName = getSocialServiceLabel( service );

	// The server won't email a code (or link) to some accounts, e.g. ones that turned login links
	// off. They can still prove ownership with their password or the service they signed up with.
	const cannotReceiveCode = sendCodeError?.code === 'unauthorized';

	const getSendCodeErrorText = () => {
		if ( cannotReceiveCode ) {
			return canUsePassword
				? translate(
						'This account can’t receive login codes. Use your password, or log in with the service you used to create it.'
					)
				: translate(
						'This account can’t receive login codes. Log in with the service you used to create it.'
					);
		}

		return sendCodeError.message || translate( 'We couldn’t send the code. Please try again.' );
	};

	return (
		<form className="login__social-link-confirm is-social-first" onSubmit={ onSubmit } noValidate>
			<Card className="login__form">
				<div className="login__form-userdata">
					<FormLabel htmlFor="socialLinkEmail" hasCoreStylesNoCaps>
						{ translate( 'Email address' ) }
					</FormLabel>
					<FormTextInput
						id="socialLinkEmail"
						name="usernameOrEmail"
						autoComplete="username"
						value={ email }
						readOnly
						hasCoreStyles
					/>

					{ isPasswordMode && (
						<div className="login__form-password">
							<FormLabel htmlFor="socialLinkPassword" hasCoreStylesNoCaps>
								{ translate( 'Password' ) }
							</FormLabel>
							<FormPasswordInput
								id="socialLinkPassword"
								name="password"
								autoCapitalize="off"
								autoComplete="current-password"
								className={ passwordError ? 'is-error' : undefined }
								value={ password }
								onChange={ onPasswordChange }
								disabled={ isPasswordFormDisabled }
								hasCoreStyles
							/>
							{ passwordError && <FormInputValidation isError text={ passwordError } /> }
						</div>
					) }

					{ ! isPasswordMode && sendCodeError && (
						<FormInputValidation isError text={ getSendCodeErrorText() } />
					) }
				</div>

				{ /* Always mounted: the automatic account lookup can wait on a challenge before a password
				     is offered, and remounting the challenge would retire the session. */ }
				{ challenge }

				<div className="login__form-action">
					{ isPasswordMode ? (
						<Button
							variant="primary"
							type="submit"
							disabled={ isPasswordFormDisabled || isPasswordSubmitBlocked || ! password }
							isBusy={ isPasswordFormDisabled }
							__next40pxDefaultSize
						>
							{ translate( 'Log in and connect %(service)s', { args: { service: serviceName } } ) }
						</Button>
					) : (
						<Button
							variant="primary"
							type="submit"
							disabled={ isSendingCode || cannotReceiveCode }
							isBusy={ isSendingCode }
							__next40pxDefaultSize
						>
							{ isSendingCode ? translate( 'Sending code…' ) : translate( 'Email me a code' ) }
						</Button>
					) }
				</div>

				{ socialButtons && (
					<div className="login__social-link-confirm-social">
						<p className="login__social-link-confirm-social-label">
							{ translate( 'Or confirm with' ) }
						</p>
						{ socialButtons }
					</div>
				) }

				<div className="login__social-link-confirm-links">
					{ isPasswordMode && (
						<Button variant="link" onClick={ showCodeOption }>
							{ translate( 'Email me a code instead' ) }
						</Button>
					) }
					{ ! isPasswordMode && canUsePassword && (
						<Button variant="link" onClick={ showPasswordForm }>
							{ translate( 'Use your password instead' ) }
						</Button>
					) }
					<Button variant="link" onClick={ useDifferentAccount }>
						{ translate( 'Use a different account' ) }
					</Button>
				</div>
			</Card>
		</form>
	);
};

export default connect(
	( state ) => ( {
		currentQuery: getCurrentQueryArguments( state ),
		isSendingCode: isFetchingMagicLoginEmail( state ),
		publicToken: getMagicLoginPublicToken( state ),
		sendCodeError: getMagicLoginRequestEmailError( state ),
	} ),
	{
		sendEmailLogin,
		resetMagicLoginRequestForm,
		recordTracksEvent,
	}
)( SocialLinkConfirm );
