import config from '@automattic/calypso-config';

type Query = Record< string, unknown > | null | undefined | false;

/**
 * Until launch, Claude shows only to people whose URL asks for it. `service=claude` marks the return
 * from Claude, which drops the other arguments: the button on the page finishes that sign-in.
 */
export function shouldShowSignInWithClaude( ...queries: Query[] ): boolean {
	return (
		config.isEnabled( 'sign-in-with-claude' ) &&
		queries.some(
			( query ) =>
				!! query &&
				( query.signin_claude === '1' || query.idp_hint === 'claude' || query.service === 'claude' )
		)
	);
}
