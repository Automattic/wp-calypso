import config from '@automattic/calypso-config';

interface ChatGPTLoginPage {
	allowedSocialServices?: string[] | null;
	currentQuery?: Record< string, unknown > | null;
	currentRoute?: string | null;
	initialQuery?: Record< string, unknown > | null;
	isJetpack?: boolean;
	isWoo?: boolean;
	oauth2Client?: object | null;
}

/**
 * Whether the login page is a return from ChatGPT whose code or error the ChatGPT button handles.
 * It must be false whenever that button doesn't render, or finds the code already used, because
 * nothing else handles the return.
 */
export function isChatGPTLoginReturn( {
	allowedSocialServices,
	currentQuery,
	currentRoute,
	initialQuery,
	isJetpack,
	isWoo,
	oauth2Client,
}: ChatGPTLoginPage ): boolean {
	return Boolean(
		config.isEnabled( 'signup/social' ) &&
		config.isEnabled( 'sign-in-with-chatgpt' ) &&
		! isJetpack &&
		! oauth2Client &&
		! isWoo &&
		( ! allowedSocialServices || allowedSocialServices.includes( 'chatgpt' ) ) &&
		currentRoute?.startsWith( '/log-in/chatgpt/callback' ) &&
		initialQuery?.service === 'chatgpt' &&
		// The button takes the code out of the URL, so a later visit from the history has none.
		( currentQuery?.error || ( currentQuery?.code && currentQuery.code === initialQuery.code ) )
	);
}
