export type OAuth2Service = 'chatgpt' | 'claude' | 'github' | 'paypal';

type OAuth2ServiceConfig = {
	label: string;
	startUrl: string;
	startArgs?: Record< string, string >;
	/** Exchange failures whose server message replaces the generic notice. */
	serverMessageErrorCodes?: readonly string[];
};

export const OAUTH2_SERVICES: Record< OAuth2Service, OAuth2ServiceConfig > = {
	chatgpt: {
		label: 'ChatGPT',
		startUrl: 'https://public-api.wordpress.com/wpcom/v2/social-oidc/chatgpt/app-authorize',
	},
	claude: {
		label: 'Claude',
		startUrl: 'https://public-api.wordpress.com/wpcom/v2/social-oidc/claude/app-authorize',
		serverMessageErrorCodes: [ 'invalid_auth_code' ],
	},
	github: {
		label: 'GitHub',
		startUrl: 'https://public-api.wordpress.com/wpcom/v2/hosting/github/app-authorize',
		startArgs: { scope: encodeURIComponent( 'read:user,user:email' ) },
	},
	paypal: {
		label: 'PayPal',
		startUrl: 'https://public-api.wordpress.com/wpcom/v2/hosting/paypal/app-authorize',
	},
};
