import { Card, FormInputValidation, FormLabel } from '@automattic/components';
import { localizeUrl } from '@automattic/i18n-utils';
import { Button } from '@wordpress/components';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import ActionPanelLink from 'calypso/components/action-panel/link';
import FormFieldset from 'calypso/components/forms/form-fieldset';
import FormVerificationCodeInput from 'calypso/components/forms/form-verification-code-input';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { isWebAuthnSupported } from 'calypso/lib/webauthn';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import {
	formUpdate,
	loginUserWithTwoFactorVerificationCode,
	sendSmsCode,
} from 'calypso/state/login/actions';
import {
	getTwoFactorAuthNonce,
	getTwoFactorAuthRequestError,
	isTwoFactorEnhancedSecurityEnabled,
} from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import { getTwoFactorHelpText } from './get-two-factor-help-text';
import { getVerificationCodeErrorMessage } from './get-verification-code-error-message';
import TwoFactorActions from './two-factor-actions';

import './verification-code-form.scss';

class VerificationCodeForm extends Component {
	state = {
		twoStepCode: '',
		isDisabled: true,
	};

	isActive = false;

	componentDidMount() {
		this.isActive = true;
		// eslint-disable-next-line react/no-did-mount-set-state
		this.setState( { isDisabled: false }, () => {
			this.input.focus();
		} );
	}

	componentDidUpdate( prevProps ) {
		const { twoFactorAuthRequestError, twoFactorAuthType } = this.props;

		const hasNewError = ! prevProps.twoFactorAuthRequestError && twoFactorAuthRequestError;
		const isNewPage = prevProps.twoFactorAuthType !== twoFactorAuthType;

		if ( isNewPage || ( hasNewError && twoFactorAuthRequestError.field === 'twoStepCode' ) ) {
			setTimeout( () => this.input.focus(), 0 );
		}
	}

	componentWillUnmount() {
		this.isActive = false;
	}

	onChangeField = ( event ) => {
		const { name, value = '' } = event.target;

		this.props.formUpdate();

		this.setState( { [ name ]: value } );
	};

	// Keep the login and path that this check started with. A late answer must not label a newer one.
	captureStep( attempt ) {
		const { currentQuery, mcpOAuthPath: path } = this.props;
		return ( event ) => {
			if ( this.isActive && currentQuery === this.props.currentQuery ) {
				recordMcpOAuthStep( attempt, { step: 'two_factor', method: 'other', path, ...event } );
			}
		};
	}

	onSubmitForm = ( event ) => {
		event.preventDefault();

		const { onSuccess, twoFactorAuthType: _twoFactorAuthType, twoFactorEmailNonce } = this.props;
		const { twoStepCode } = this.state;
		const twoFactorAuthType = twoFactorEmailNonce ? 'email' : _twoFactorAuthType;

		this.props.recordTracksEvent( 'calypso_login_two_factor_verification_code_submit' );
		const attempt = getMcpOAuthLoginAttempt( this.props.currentQuery );
		const recordStep = this.captureStep( attempt );
		recordStep( { result: 'started', entry: 'manual' } );

		this.setState( { isDisabled: true } );

		this.props
			.loginUserWithTwoFactorVerificationCode( twoStepCode, twoFactorAuthType )
			.then( () => {
				this.props.recordTracksEvent( 'calypso_login_two_factor_verification_code_success' );

				onSuccess( attempt );
			} )
			.catch( ( error ) => {
				// The two-step endpoint sends no fresh nonce with this error, so another
				// submit would reuse the stale one and fail the same way. Leave the form
				// disabled rather than offer a retry that cannot work. The message reaches
				// the user through the page-level notice, because the error carries the
				// `global` field, and the login footer already links back to /log-in.
				this.setState( { isDisabled: error.code === 'invalid_two_step_nonce' } );

				this.props.recordTracksEvent( 'calypso_login_two_factor_verification_code_failure', {
					error_code: error.code,
					error_message: error.message,
				} );
				// Without an answer or a live session, the server did not judge the code.
				const isRejected =
					error.code && ! [ 'network_error', 'invalid_two_step_nonce' ].includes( error.code );
				recordStep( {
					result: 'failure',
					reason: isRejected ? 'verification_failed' : 'other',
				} );
			} );
	};

	saveRef = ( input ) => {
		this.input = input;
	};

	render() {
		const {
			isEnhancedSecurityEnabled,
			translate,
			twoFactorAuthRequestError: requestError,
			twoFactorAuthType,
			switchTwoFactorAuthType,
			twoFactorEmailNonce,
			isGravPoweredClient,
		} = this.props;

		let buttonText = translate( 'Continue' );
		let labelText = translate( 'Verification code' );
		let smallPrint;
		let enhancedSecurityNotice;

		if ( twoFactorAuthType === 'backup' ) {
			labelText = translate( 'Backup code' );
			smallPrint = (
				<div className="two-factor-authentication__small-print">
					{ translate( 'Can’t access your backup codes? {{link}}Contact\u00A0support{{/link}}', {
						components: {
							link: (
								<ActionPanelLink
									href={ localizeUrl( 'https://wordpress.com/support/account-recovery/' ) }
								/>
							),
						},
					} ) }
				</div>
			);
			buttonText = translate( 'Continue with backup code' );

			// Without passkey support, a backup code is the only way in for these accounts.
			if ( isEnhancedSecurityEnabled && ! isWebAuthnSupported() ) {
				enhancedSecurityNotice = (
					<p className="verification-code-form__help-text">
						{ translate(
							'Enhanced account security is on, so you need a passkey or security key to log in.'
						) }{ ' ' }
						{ translate(
							'This browser doesn’t support passkeys or security keys, so use a backup code instead.'
						) }
					</p>
				);
			}
		}

		return (
			<form
				className="two-factor-authentication__verification-code-form-wrapper"
				onSubmit={ this.onSubmitForm }
			>
				<Card className="two-factor-authentication__verification-code-form">
					{ enhancedSecurityNotice }
					{ /* Every other client shows this as the subtitle of the account template. */ }
					{ isGravPoweredClient && (
						<p className="verification-code-form__help-text">
							{ getTwoFactorHelpText( twoFactorAuthType, !! twoFactorEmailNonce, translate ) }
						</p>
					) }

					<FormFieldset>
						<FormLabel htmlFor="twoStepCode">{ labelText }</FormLabel>
						{ /* The use of `autoFocus` is intentional in this step. */ }
						<FormVerificationCodeInput
							autoFocus // eslint-disable-line jsx-a11y/no-autofocus
							value={ this.state.twoStepCode }
							onChange={ this.onChangeField }
							isError={ requestError && requestError.field === 'twoStepCode' }
							id="twoStepCode"
							name="twoStepCode"
							// An email nonce means the code was emailed, whatever the route says.
							// Resolved the same way onSubmitForm does.
							method={ twoFactorEmailNonce ? 'email' : twoFactorAuthType }
							ref={ this.saveRef }
							disabled={ this.state.isDisabled }
							placeholder={ this.props.verificationCodeInputPlaceholder }
						/>
						{ requestError && requestError.field === 'twoStepCode' && (
							<FormInputValidation
								isError
								text={ getVerificationCodeErrorMessage(
									requestError,
									twoFactorAuthType,
									translate
								) }
							/>
						) }

						{ smallPrint }
					</FormFieldset>

					<Button
						type="submit"
						variant="primary"
						disabled={ this.state.isDisabled }
						accessibleWhenDisabled
						__next40pxDefaultSize
					>
						{ buttonText }
					</Button>
				</Card>

				<TwoFactorActions
					twoFactorAuthType={ twoFactorAuthType }
					switchTwoFactorAuthType={ switchTwoFactorAuthType }
				/>
			</form>
		);
	}
}

export default connect(
	( state ) => ( {
		currentQuery: getCurrentQueryArguments( state ),
		isEnhancedSecurityEnabled: isTwoFactorEnhancedSecurityEnabled( state ),
		twoFactorAuthRequestError: getTwoFactorAuthRequestError( state ),
		twoFactorEmailNonce: getTwoFactorAuthNonce( state, 'email' ),
	} ),
	{
		formUpdate,
		loginUserWithTwoFactorVerificationCode,
		recordTracksEvent,
		sendSmsCode,
	}
)( localize( VerificationCodeForm ) );
