import { Card, FormInputValidation, FormLabel } from '@automattic/components';
import { Button } from '@wordpress/components';
import { useTranslate } from 'i18n-calypso';
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { connect } from 'react-redux';
import FormPasswordInput from 'calypso/components/forms/form-password-input';
import FormTextInput from 'calypso/components/forms/form-text-input';
import VerifyLoginCode from 'calypso/login/magic-login/verify-login-code';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { sendEmailLogin } from 'calypso/state/auth/actions';
import { resetMagicLoginRequestForm } from 'calypso/state/login/magic-login/actions';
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

	const sendCode = ( { isResend = false } = {} ) => {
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
		} );
	};

	const showPasswordForm = ( event ) => {
		event.preventDefault();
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

				{ isPasswordMode && challenge }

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

SocialLinkConfirm.propTypes = {
	service: PropTypes.string.isRequired,
	email: PropTypes.string.isRequired,
	redirectTo: PropTypes.string,
	canUsePassword: PropTypes.bool,
	password: PropTypes.string,
	passwordError: PropTypes.node,
	isPasswordFormDisabled: PropTypes.bool,
	isPasswordSubmitBlocked: PropTypes.bool,
	challenge: PropTypes.node,
	onPasswordChange: PropTypes.func.isRequired,
	onPasswordSubmit: PropTypes.func.isRequired,
	onCodeVerified: PropTypes.func.isRequired,
	onUseDifferentAccount: PropTypes.func.isRequired,
	// Other social logins that can prove ownership instead, rendered under "Or confirm with".
	socialButtons: PropTypes.node,
};

export default connect(
	( state ) => ( {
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
