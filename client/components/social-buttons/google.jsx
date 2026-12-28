import config from '@automattic/calypso-config';
import { loadScript } from '@automattic/load-script';
import { Button } from '@wordpress/components';
import clsx from 'clsx';
import { localize } from 'i18n-calypso';
import { cloneElement, Component, Fragment } from 'react';
import { connect } from 'react-redux';
import wpcomRequest from 'wpcom-proxy-request';
import GoogleIcon from 'calypso/components/social-icons/google';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import { recordTracksEventWithClientId as recordTracksEvent } from 'calypso/state/analytics/actions';
import { isFormDisabled } from 'calypso/state/login/selectors';
import { getErrorFromHTTPError, postLoginRequest } from 'calypso/state/login/utils';
import { errorNotice } from 'calypso/state/notices/actions';
import getInitialQueryArguments from 'calypso/state/selectors/get-initial-query-arguments';
import { getProviderAttempt, observeRedirectReturn } from './mcp-oauth';
import { getUxMode, getRedirectUri } from './utils';

import '@automattic/components/styles/wp-button-override.scss';
import './style.scss';

const noop = () => {};

export class GoogleSocialButton extends Component {
	static defaultProps = {
		onClick: noop,
	};

	constructor( props ) {
		super( props );

		this.handleClick = this.handleClick.bind( this );
	}

	componentDidMount() {
		const { callbackQuery, currentQuery } = this.props;
		if (
			callbackQuery?.error &&
			! callbackQuery.code &&
			( callbackQuery.service === 'google' || ( ! callbackQuery.service && callbackQuery.state ) )
		) {
			observeRedirectReturn(
				callbackQuery,
				getProviderAttempt( currentQuery, this.props ),
				'google',
				'failure',
				this.props.isLogin
			);
			this.props.onError?.();
		}
		if (
			this.props.authCodeFromRedirect &&
			[ 'github', 'paypal', 'claude', 'chatgpt' ].indexOf( this.props.serviceFromRedirect ) === -1
		) {
			this.handleAuthorizationCode( {
				auth_code: this.props.authCodeFromRedirect,
				redirect_uri: this.props.redirectUri,
				state: this.props.state,
				onError: this.props.onError,
				attempt: observeRedirectReturn(
					this.props.callbackQuery,
					getProviderAttempt( this.props.currentQuery, this.props ),
					'google',
					'returned',
					this.props.isLogin
				),
			} );
		}
	}

	async initializeGoogleSignIn( state, attempt ) {
		const googleSignIn = await this.loadGoogleIdentityServicesAPI();

		if ( ! googleSignIn ) {
			this.props.recordTracksEvent( 'calypso_social_button_failure', {
				social_account_type: 'google',
				starting_point: this.props.startingPoint,
				error_code: 'google_identity_services_api_not_loaded',
			} );

			this.props.showErrorNotice(
				this.props.translate( 'Something went wrong while trying to load Google sign-in.' )
			);

			return;
		}

		const request = { attempt };
		this.client = googleSignIn.initCodeClient( {
			client_id: config( 'google_oauth_client_id' ),
			scope: 'openid profile email',
			ux_mode: this.props.uxMode,
			redirect_uri: this.props.redirectUri,
			state: state,
			callback: ( response ) => {
				if ( response.error ) {
					recordMcpOAuthStep( request.attempt, {
						step: 'provider_return',
						result: 'failure',
						method: 'google',
						entry: 'manual',
					} );
					this.props.recordTracksEvent( 'calypso_social_button_failure', {
						social_account_type: 'google',
						starting_point: this.props.startingPoint,
						error_code: response.error,
					} );

					return;
				}

				recordMcpOAuthStep( request.attempt, {
					step: 'provider_return',
					result: response.code ? 'returned' : 'failure',
					method: 'google',
					entry: 'manual',
				} );
				this.handleAuthorizationCode( {
					auth_code: response.code,
					state: response.state,
					attempt: response.code ? request.attempt : null,
					entry: 'manual',
				} );
			},
		} );
		this.clientRequest = request;
	}

	async loadGoogleIdentityServicesAPI() {
		if ( ! window?.google?.accounts?.oauth2 ) {
			try {
				await loadScript( 'https://accounts.google.com/gsi/client' );
			} catch {
				// It's safe to ignore loading errors because if Google is blocked in some way the the button will be disabled.
				return null;
			}
		}

		return window?.google?.accounts?.oauth2 ?? null;
	}

	async handleAuthorizationCode( { auth_code, redirect_uri, state, attempt, entry, onError } ) {
		let response;
		try {
			response = await postLoginRequest( 'exchange-social-auth-code', {
				service: 'google',
				auth_code,
				redirect_uri,
				client_id: config( 'wpcom_signup_id' ),
				client_secret: config( 'wpcom_signup_key' ),
				state,
			} );
		} catch ( httpError ) {
			recordMcpOAuthStep( attempt, {
				step: 'exchange',
				result: 'failure',
				method: 'google',
				reason: 'exchange_failed',
				entry,
			} );
			const { code: error_code } = getErrorFromHTTPError( httpError );

			if ( error_code ) {
				this.props.recordTracksEvent( 'calypso_social_button_auth_code_exchange_failure', {
					social_account_type: 'google',
					starting_point: this.props.startingPoint,
					error_code,
				} );
			}

			this.props.showErrorNotice(
				this.props.translate(
					'Something went wrong when trying to connect with Google. Please try again.'
				)
			);
			onError?.();

			return;
		}

		recordMcpOAuthStep( attempt, { step: 'exchange', result: 'success', method: 'google', entry } );
		this.props.recordTracksEvent( 'calypso_social_button_auth_code_exchange_success', {
			social_account_type: 'google',
			starting_point: this.props.startingPoint,
		} );

		const { access_token, id_token } = response.body.data;

		const result = { service: 'google', access_token, id_token };
		// Another login or signup can start while this exchange is pending.
		if ( this.props.isLogin || this.props.mcpOAuthAttempt ) {
			this.props.responseHandler( result, attempt ?? null );
		} else {
			this.props.responseHandler( result );
		}
	}

	async fetchNonceAndInitializeGoogleSignIn( attempt ) {
		try {
			const response = await wpcomRequest( {
				path: '/generate-authorization-nonce',
				apiNamespace: 'wpcom/v2',
				method: 'GET',
			} );
			const state = response.nonce;

			await this.initializeGoogleSignIn( state, attempt );
		} catch ( error ) {
			this.props.showErrorNotice(
				this.props.translate(
					'Error fetching nonce or initializing Google sign-in. Please try again.'
				)
			);
		}
	}

	async handleClick( event ) {
		event.preventDefault();
		event.stopPropagation();

		if ( this.props.onClick ) {
			this.props.onClick( event );
		}

		const attempt = getProviderAttempt( this.props.currentQuery, this.props );
		await this.fetchNonceAndInitializeGoogleSignIn( attempt );

		if ( this.client ) {
			// When the setup fails, this is still the client of an earlier click. Its popups give
			// the same response, so credit neither login if they differ.
			if ( this.clientRequest.attempt?.attempt_id !== attempt?.attempt_id ) {
				this.clientRequest.attempt = null;
			}
			recordMcpOAuthStep( this.clientRequest.attempt, {
				step: 'provider_handoff',
				result: 'started',
				method: 'google',
				entry: 'manual',
			} );
		}
		this.client?.requestCode();
	}

	render() {
		const isDisabled = Boolean( this.props.isFormDisabled );

		const { children } = this.props;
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
						className="a8c-components-wp-button social-buttons__button google"
						onClick={ this.handleClick }
						data-social-service="google"
						disabled={ isDisabled }
						variant="secondary"
						__next40pxDefaultSize
					>
						<GoogleIcon isDisabled={ isDisabled } width={ 19 } height={ 19 } />

						<span className="social-buttons__service-name">
							{ this.props.translate( 'Continue with %(service)s', {
								args: { service: 'Google' },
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
		callbackQuery:
			ownProps.isLogin && state.route?.query?.current !== state.route?.query?.initial
				? null
				: state.route?.query?.initial,
		authCodeFromRedirect: getInitialQueryArguments( state ).code,
		serviceFromRedirect: getInitialQueryArguments( state ).service,
		state: getInitialQueryArguments( state ).state,
		uxMode: getUxMode( state ),
		redirectUri: getRedirectUri( 'google', state, ownProps.isLogin ),
		startingPoint: ownProps.isLogin ? 'login' : 'signup',
	} ),
	{
		recordTracksEvent,
		showErrorNotice: errorNotice,
	}
)( localize( GoogleSocialButton ) );
