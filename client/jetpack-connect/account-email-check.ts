export interface AccountEmailCheck {
	/** Null when the site didn't send its user's email. */
	emailsMatch: boolean | null;
	emailVerified: boolean;
	needsConfirmation: boolean;
}

export interface AccountEmailCheckInput {
	siteUserEmail?: string | null;
	accountEmail?: string | null;
	isEmailVerified?: boolean | null;
}

function normalizeEmail( email: string | null | undefined ): string {
	return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

/**
 * Compares the site user's email (`authQuery.userEmail`) with the WordPress.com account's.
 * Anyone can create an account with an email they don't own, so a match only counts when
 * the account's email is verified.
 * @param input Emails to compare.
 * @param input.siteUserEmail The site user's email, from the connect URL.
 * @param input.accountEmail The WordPress.com account's email.
 * @param input.isEmailVerified Whether the WordPress.com account's email is verified.
 * @returns The result, and whether approving needs a separate confirmation.
 */
export function getAccountEmailCheck( {
	siteUserEmail,
	accountEmail,
	isEmailVerified,
}: AccountEmailCheckInput ): AccountEmailCheck {
	const normalizedSiteUserEmail = normalizeEmail( siteUserEmail );
	const emailsMatch = normalizedSiteUserEmail
		? normalizedSiteUserEmail === normalizeEmail( accountEmail )
		: null;
	const emailVerified = !! isEmailVerified;

	return {
		emailsMatch,
		emailVerified,
		needsConfirmation: emailsMatch === false || ! emailVerified,
	};
}
