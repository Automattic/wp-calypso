import config from '@automattic/calypso-config';
import { loadScript } from '@automattic/load-script';
import requestExternalAccess from '@automattic/request-external-access';
import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { cloneElement, Component, Fragment } from 'react';
import { connect } from 'react-redux';
import AppleIcon from 'calypso/components/social-icons/apple';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { isFormDisabled } from 'calypso/state/login/selectors';
import { getProviderAttempt } from './mcp-oauth';
import { getUxMode, getRedirectUri } from './utils';

import '@automattic/components/styles/wp-button-override.scss';
import './style.scss';

const appleClientUrl =
	'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
const connectUrlPopupFLow =
	'https://public-api.wordpress.com/connect/?magic=keyring&service=apple&action=request&for=connect';
const noop = () => {};

export class AppleLoginButton extends Component {
	static defaultProps = {
		onClick: noop,
		scope: 'name email',
		uxMode: 'popup',
		queryString: null,
	};

	appleClient = null;

	getUxMode() {
		return config.isEnabled( 'sign-in-with-apple/redirect' ) ? 'redirect' : this.props.uxMode;
	}

	componentDidMount() {
		if ( ! config.isEnabled( 'sign-in-with-apple' ) ) {
			return;
		}

		if ( this.getUxMode() === 'redirect' ) {
			this.props.socialServiceResponse &&
				this.handleSocialResponseFromRedirect( this.props.socialServiceResponse );
			this.loadAppleClient();
		}
	}

	handleSocialResponseFromRedirect( socialServiceResponse ) {
		const { client_id, state, user_email, user_name, id_token } = socialServiceResponse;

		if ( client_id !== config( 'apple_oauth_client_id' ) ) {
			return;
		}

		const storedOauth2State = window.sessionStorage.getItem( 'siwa_state' );
		window.sessionStorage.removeItem( 'siwa_state' );

		if ( state !== storedOauth2State ) {
			return;
		}

		recordMcpOAuthStep( getProviderAttempt( this.props.currentQuery, this.props ), {
			step: 'provider_return',
			result: 'returned',
			method: 'apple',
		} );
		this.props.responseHandler( {
			service: 'apple',
			id_token: id_token,
			user_name: user_name,
			user_email: user_email,
		} );
	}

	async loadAppleClient() {
		if ( this.appleClient ) {
			return this.appleClient;
		}

		if ( ! window.AppleID ) {
			await loadScript( appleClientUrl ).catch( () => {} );
		}

		// Content blockers block Apple's script or serve an empty stand-in; the button then does nothing.
		if ( ! window.AppleID ) {
			return null;
		}

		const nonce = crypto.randomUUID();
		window.sessionStorage.setItem( 'siwa_state', nonce );

		window.AppleID.auth.init( {
			clientId: config( 'apple_oauth_client_id' ),
			scope: this.props.scope,
			redirectURI: this.props.redirectUri,
			state: JSON.stringify( {
				oauth2State: nonce,
				originalUrlPath: this.props.isLogin ? null : window?.location?.pathname,
				queryString: this.props.queryString,
			} ),
		} );

		this.appleClient = window.AppleID;

		return this.appleClient;
	}

	handleClick = ( event ) => {
		event.preventDefault();

		if ( this.props.onClick ) {
			this.props.onClick( event );
		}

		const attempt = getProviderAttempt( this.props.currentQuery, this.props );
		const handoff = () =>
			recordMcpOAuthStep( attempt, {
				step: 'provider_handoff',
				result: 'started',
				method: 'apple',
				entry: 'manual',
			} );
		if ( this.getUxMode() === 'popup' ) {
			handoff();
			requestExternalAccess( connectUrlPopupFLow, ( result ) => {
				// Closing the popup without a response calls back with an empty object.
				if ( result?.keyring_id ) {
					recordMcpOAuthStep( attempt, {
						step: 'provider_return',
						result: 'returned',
						method: 'apple',
						entry: 'manual',
					} );
				}
				const response = { service: 'apple', ...result };
				// A second click can belong to another login or signup by the time this popup returns.
				if ( this.props.isLogin || this.props.mcpOAuthAttempt ) {
					this.props.responseHandler( response, result?.keyring_id ? ( attempt ?? null ) : null );
				} else {
					this.props.responseHandler( response );
				}
			} );
			return;
		}

		if ( this.getUxMode() === 'redirect' ) {
			this.loadAppleClient().then( ( AppleID ) => {
				if ( AppleID ) {
					handoff();
				}
				return AppleID?.auth.signIn();
			} );
			return;
		}
	};

	render() {
		if ( ! config.isEnabled( 'sign-in-with-apple' ) ) {
			return null;
		}

		const { children, isFormDisabled: isDisabled } = this.props;
		let customButton = null;

		if ( children ) {
			const childProps = {
				className: clsx( { disabled: isDisabled } ),
				onClick: this.handleClick,
			};

			customButton = cloneElement( children, childProps );
		}

		return (
			<Fragment>
				{ customButton ? (
					customButton
				) : (
					<Button
						className="a8c-components-wp-button social-buttons__button apple"
						disabled={ isDisabled }
						data-social-service="apple"
						onClick={ this.handleClick }
						variant="secondary"
						__next40pxDefaultSize
					>
						<AppleIcon isDisabled={ isDisabled } width={ 17 } height={ 17 } />

						<span className="social-buttons__service-name">
							{ this.props.translate( 'Continue with %(service)s', {
								args: { service: 'Apple' },
								comment:
									'%(service)s is the name of a third-party authentication provider, e.g. "Google", "Facebook", "Apple" ...',
							} ) }
						</span>
					</Button>
				) }
			</Fragment>
		);
	}
}

export default connect(
	( state, ownProps ) => ( {
		isFormDisabled: isFormDisabled( state ),
		currentQuery: state.route?.query?.current,
		uxMode: getUxMode( state ),
		redirectUri: getRedirectUri( 'apple', state, ownProps.isLogin ),
	} ),
	null
)( localize( AppleLoginButton ) );
