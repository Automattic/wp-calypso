import config from '@automattic/calypso-config';

type Query = Record< string, unknown > | null | undefined | false;

/**
 * Until launch, the Claude button starts a sign-in only for people whose URL has `signin_claude=1`.
 * It also shows on a return from Claude (`service=claude`), wherever that sign-in started: the button
 * is what exchanges the returned code, so without it the sign-in would stop there.
 */
export function shouldShowSignInWithClaude( ...queries: Query[] ): boolean {
	return (
		config.isEnabled( 'sign-in-with-claude' ) &&
		queries.some(
			( query ) => !! query && ( query.signin_claude === '1' || query.service === 'claude' )
		)
	);
}
