import { browserLocation } from '@automattic/calypso-url';
import { MouseEvent, ReactNode } from 'react';
import { clearStoredClaudeConnectorRedirect } from 'calypso/blocks/login/utils/claude-connector';
import SocialLoginButton, {
	SocialLoginButtonProps,
} from 'calypso/components/social-buttons/social-login-button';
import ChatGPTIcon from 'calypso/components/social-icons/chatgpt';
import ClaudeIcon from 'calypso/components/social-icons/claude';
import GitHubIcon from 'calypso/components/social-icons/github';
import PayPalIcon from 'calypso/components/social-icons/paypal';
import { recordMcpOAuthStep } from 'calypso/lib/login/mcp-oauth-step';
import {
	getChatGPTConnectorRedirect,
	withChatGPTConnector,
} from 'calypso/login/chatgpt-connector/storage';

import '@automattic/components/styles/wp-button-override.scss';
import './style.scss';

type RedirectService = 'github' | 'paypal' | 'claude' | 'chatgpt';

type ServiceConfig = Pick< SocialLoginButtonProps, 'label' | 'serverMessageErrorCodes' > & {
	Icon: ( props: { isDisabled?: boolean } ) => ReactNode;
	getStartPath: ( redirectUri: string ) => string;
};

const SERVICES: Record< RedirectService, ServiceConfig > = {
	github: {
		label: 'GitHub',
		Icon: GitHubIcon,
		getStartPath: ( redirectUri ) =>
			`hosting/github/app-authorize?redirect_uri=${ redirectUri }&scope=${ encodeURIComponent(
				'read:user,user:email'
			) }&ux_mode=redirect`,
	},
	paypal: {
		label: 'PayPal',
		Icon: PayPalIcon,
		getStartPath: ( redirectUri ) =>
			`hosting/paypal/app-authorize?redirect_uri=${ redirectUri }&ux_mode=redirect`,
	},
	claude: {
		label: 'Claude',
		Icon: ClaudeIcon,
		getStartPath: ( redirectUri ) =>
			`social-oidc/claude/app-authorize?redirect_uri=${ encodeURIComponent(
				redirectUri
			) }&ux_mode=redirect`,
		serverMessageErrorCodes: [ 'invalid_auth_code' ],
	},
	chatgpt: {
		label: 'ChatGPT',
		Icon: ChatGPTIcon,
		getStartPath: ( redirectUri ) =>
			`social-oidc/chatgpt/app-authorize?redirect_uri=${ encodeURIComponent(
				redirectUri
			) }&ux_mode=redirect`,
	},
};

type Props = Omit<
	SocialLoginButtonProps,
	'service' | 'label' | 'icon' | 'onClick' | 'serverMessageErrorCodes'
> & {
	onClick?: ( event: MouseEvent< HTMLButtonElement > ) => void;
};

export const getRedirectLoginStartUrl = ( service: RedirectService, redirectUri: string ) =>
	`https://public-api.wordpress.com/wpcom/v2/${ SERVICES[ service ].getStartPath(
		redirectUri.split( '?' )[ 0 ]
	) }`;

export const createRedirectLoginButton = ( service: RedirectService ) => {
	const { label, Icon, serverMessageErrorCodes } = SERVICES[ service ];

	return function RedirectLoginButton( { onClick, ...rest }: Props ) {
		return (
			<SocialLoginButton
				service={ service }
				label={ label }
				icon={ ( { isDisabled } ) => <Icon isDisabled={ isDisabled } /> }
				serverMessageErrorCodes={ serverMessageErrorCodes }
				onClick={ ( e, redirectUri, attempt ) => {
					onClick?.( e );

					if ( service === 'claude' && ! rest.isLogin ) {
						clearStoredClaudeConnectorRedirect();
					}

					const start = getRedirectLoginStartUrl( service, redirectUri );
					recordMcpOAuthStep( attempt, {
						step: 'provider_handoff',
						result: 'started',
						method: service === 'paypal' ? 'other' : service,
						entry: 'manual',
					} );
					browserLocation.assign(
						service === 'chatgpt' && rest.isLogin
							? withChatGPTConnector( start, getChatGPTConnectorRedirect() )
							: start
					);
				} }
				{ ...rest }
			/>
		);
	};
};

export const ClaudeLoginButton = createRedirectLoginButton( 'claude' );
export const ChatGPTLoginButton = createRedirectLoginButton( 'chatgpt' );
