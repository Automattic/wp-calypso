import config from '@automattic/calypso-config';

type Query = Record< string, unknown > | null | undefined | false;

/**
 * Until launch, the ChatGPT button starts a sign-in only for people whose URL has `signin_chatgpt=1`.
 * It also shows on a return from ChatGPT (`service=chatgpt`), wherever that sign-in started: the
 * button is what exchanges the returned code, so without it the sign-in would stop there.
 *
 * This gates only where a ChatGPT sign-in starts. The callback, the ownership proof, the signup
 * continuation and the connector depend on the `sign-in-with-chatgpt` flag alone.
 */
export function shouldShowSignInWithChatGPT( ...queries: Query[] ): boolean {
	return (
		config.isEnabled( 'sign-in-with-chatgpt' ) &&
		queries.some(
			( query ) => !! query && ( query.signin_chatgpt === '1' || query.service === 'chatgpt' )
		)
	);
}
