import { Card, Spinner } from '@automattic/components';
import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { getMcpOAuthLoginAttempt } from 'calypso/login/mcp-oauth-context';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { formUpdate, loginUserWithSecurityKey } from 'calypso/state/login/actions';
import { isTwoFactorEnhancedSecurityEnabled } from 'calypso/state/login/selectors';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import TwoFactorActions from './two-factor-actions';
import './verification-code-form.scss';
import './security-key-form.scss';

class SecurityKeyForm extends Component {
	static defaultProps = {
		isWoo: false,
	};

	state = {
		isAuthenticating: false,
		isDisabled: false,
	};

	isActive = false;

	componentDidMount() {
		this.isActive = true;
		this.initiateSecurityKeyAuthentication( 'auto' );
	}

	componentWillUnmount() {
		this.isActive = false;
	}

	// Keep the login and path that this check started with. A late answer must not label a newer one.
	captureStep( attempt ) {
		const { currentQuery, mcpOAuthPath: path } = this.props;
		return ( event ) => {
			if ( this.isActive && currentQuery === this.props.currentQuery ) {
				recordMcpOAuthStep( attempt, { step: 'two_factor', method: 'other', path, ...event } );
			}
		};
	}

	initiateSecurityKeyAuthentication = ( entry ) => {
		const { onSuccess } = this.props;
		const attempt = getMcpOAuthLoginAttempt( this.props.currentQuery );
		const recordStep = this.captureStep( attempt );
		recordStep( { result: 'started', entry } );
		this.setState( { isAuthenticating: true } );
		this.props
			.loginUserWithSecurityKey()
			.then( () => onSuccess( attempt ) )
			.catch( ( error ) => {
				// Dismissing the browser prompt fails the same way as a key that doesn't match.
				recordStep( { result: 'failure', reason: 'other' } );
				// Retrying would resend the same stale nonce and fail the same way. The
				// page-level notice shows the server message and the login footer links
				// back to /log-in, so stop offering a retry that cannot work.
				this.setState( {
					isAuthenticating: false,
					isDisabled: error?.code === 'invalid_two_step_nonce',
				} );
			} );
	};

	render() {
		const { translate, isEnhancedSecurityEnabled, isWoo, switchTwoFactorAuthType } = this.props;

		// Rendered inside whichever block is showing, so it takes that block's alignment.
		const enhancedSecurityText = isEnhancedSecurityEnabled && (
			<p>
				{ translate(
					'Enhanced account security is on, so you need a passkey or security key to log in.'
				) }
			</p>
		);

		return (
			<form
				className={ clsx( 'two-factor-authentication__verification-code-form-wrapper', {
					isWoo: isWoo,
				} ) }
				onSubmit={ ( event ) => {
					event.preventDefault();
					this.initiateSecurityKeyAuthentication( 'manual' );
				} }
			>
				<Card className="two-factor-authentication__verification-code-form">
					{ ! this.state.isAuthenticating && (
						<div className="security-key-form__help-text">
							<p>
								{ translate( '{{strong}}Use your security key to finish logging in.{{/strong}}', {
									components: {
										strong: <strong />,
									},
								} ) }
							</p>
							<p>
								{ translate(
									'Insert your hardware security key, or follow the instructions in your browser or phone to log in.'
								) }
							</p>
							{ enhancedSecurityText }
						</div>
					) }
					{ this.state.isAuthenticating && (
						<div className="security-key-form__add-wait-for-key">
							<Spinner />
							<p className="security-key-form__add-wait-for-key-heading">
								{ translate( 'Waiting for security key' ) }
							</p>
							<p>
								{ translate(
									'Connect and touch your security key to log in, or follow the directions in your browser or pop-up.'
								) }
							</p>
							{ enhancedSecurityText }
						</div>
					) }
					<Button
						// eslint-disable-next-line jsx-a11y/no-autofocus
						autoFocus
						variant="primary"
						disabled={ this.state.isAuthenticating || this.state.isDisabled }
						type="submit"
						accessibleWhenDisabled
						__next40pxDefaultSize
					>
						{ translate( 'Continue with security key' ) }
					</Button>
				</Card>

				<TwoFactorActions
					twoFactorAuthType="webauthn"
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
	} ),
	{
		formUpdate,
		loginUserWithSecurityKey,
		recordTracksEvent,
	}
)( localize( SecurityKeyForm ) );
