import { SOCIAL_HANDOFF_CONNECT_ACCOUNT } from 'calypso/state/action-types';
import { getCurrentUserEmail } from 'calypso/state/current-user/selectors';
import { isFocusedSocialLinkingService } from './focused-social-linking';
import { clearSocialLinkRedirect } from './social-link-redirect';
import type { Store } from 'redux';

/**
 * A focused social link (Claude's `user_exists` handoff) lives in redux, so a login that leaves the
 * page (Apple, GitHub, or Google in redirect mode) would drop it. This keeps it in sessionStorage
 * for that round trip, for the focused services only.
 *
 * Only the service and the `access_token` are kept. For Claude that token is the server's grant
 * reference: the grant itself stays on the server, bound to this browser's binding cookie, and
 * links only into the account whose email matches the verified Claude email.
 */
export const PENDING_SOCIAL_LINK_KEY = 'login_pending_social_link';

/**
 * Shorter than the server's grant lifetime (15 minutes), because the grant is minted before the
 * record is saved: a restored link should never outlive the grant it points at.
 */
export const PENDING_SOCIAL_LINK_TTL_MS = 14 * 60 * 1000;

interface SocialLinkAuthInfo {
	service: string;
	access_token: string;
}

interface PendingSocialLink {
	service: string;
	email: string;
	authInfo: SocialLinkAuthInfo;
	savedAt: number;
}

interface SocialAccountLinkState {
	isLinking?: boolean;
	email?: string;
	authInfo?: { service?: unknown; access_token?: unknown };
}

type LoginState = {
	login?: { socialAccountLink?: SocialAccountLinkState };
};

// The login slice registers itself when the login code loads, so it can be absent from a store.
function getLink( store: Store ): SocialAccountLinkState | undefined {
	return ( store.getState() as LoginState ).login?.socialAccountLink;
}

function getStorage(): Storage | null {
	try {
		return typeof window !== 'undefined' ? window.sessionStorage : null;
	} catch {
		return null;
	}
}

function isFocusedLink( link: SocialAccountLinkState | undefined ): boolean {
	return Boolean(
		link?.isLinking &&
		link.email &&
		typeof link.authInfo?.access_token === 'string' &&
		isFocusedSocialLinkingService( link.authInfo?.service )
	);
}

export function clearPendingSocialLink(): void {
	getStorage()?.removeItem( PENDING_SOCIAL_LINK_KEY );
	clearSocialLinkRedirect();
}

/**
 * Returns the stored link while it is fresh and for a focused service. Anything else is removed.
 */
export function readPendingSocialLink( now = Date.now() ): PendingSocialLink | null {
	const raw = getStorage()?.getItem( PENDING_SOCIAL_LINK_KEY );
	if ( ! raw ) {
		return null;
	}

	let record: Partial< PendingSocialLink > | null;
	try {
		record = JSON.parse( raw );
	} catch {
		record = null;
	}

	const age = now - Number( record?.savedAt );
	const isUsable =
		record &&
		typeof record.email === 'string' &&
		record.email &&
		typeof record.authInfo?.access_token === 'string' &&
		record.authInfo.service === record.service &&
		isFocusedSocialLinkingService( record.service ) &&
		age >= 0 &&
		age < PENDING_SOCIAL_LINK_TTL_MS;

	if ( ! isUsable ) {
		clearPendingSocialLink();
		return null;
	}

	return record as PendingSocialLink;
}

function savePendingSocialLink( link: SocialAccountLinkState ): void {
	const service = link.authInfo?.service as string;
	const accessToken = link.authInfo?.access_token as string;

	// The same link saved again (e.g. after a restore) keeps its original age.
	const stored = readPendingSocialLink();
	if ( stored?.authInfo.access_token === accessToken && stored.service === service ) {
		return;
	}

	const record: PendingSocialLink = {
		service,
		email: link.email as string,
		authInfo: { service, access_token: accessToken },
		savedAt: Date.now(),
	};
	getStorage()?.setItem( PENDING_SOCIAL_LINK_KEY, JSON.stringify( record ) );
}

/**
 * Puts a stored link back into the login state after a page load. Skipped when a link is already
 * pending, and dropped when the browser is already logged in to another account, which the server
 * would refuse to link.
 */
export function restorePendingSocialLink( store: Store, path: string ): void {
	if ( ! /^\/log-in(?:[/?#]|$)/.test( path ) ) {
		return;
	}

	if ( getLink( store )?.isLinking ) {
		return;
	}

	const record = readPendingSocialLink();
	if ( ! record ) {
		return;
	}

	const currentUserEmail = getCurrentUserEmail( store.getState() );
	if ( currentUserEmail && currentUserEmail.toLowerCase() !== record.email.toLowerCase() ) {
		clearPendingSocialLink();
		return;
	}

	store.dispatch( {
		type: SOCIAL_HANDOFF_CONNECT_ACCOUNT,
		email: record.email,
		authInfo: record.authInfo,
	} );
}

const watchedStores = new WeakSet< Store >();

/**
 * Mirrors the login state's focused link into sessionStorage: saved when it starts, removed when
 * it ends (connected, cancelled, abandoned) or gives way to a link for another service.
 */
export function watchPendingSocialLink( store: Store ): void {
	if ( watchedStores.has( store ) ) {
		return;
	}
	watchedStores.add( store );

	let previous = getLink( store );

	store.subscribe( () => {
		const link = getLink( store );
		if ( link === previous ) {
			return;
		}

		const wasFocused = isFocusedLink( previous );
		previous = link;

		if ( link && isFocusedLink( link ) ) {
			savePendingSocialLink( link );
		} else if ( wasFocused || link?.isLinking ) {
			clearPendingSocialLink();
		}
	} );
}

/**
 * Restores a link left by a login that went through another site, then keeps the stored copy in step.
 */
export function setUpPendingSocialLink( store: Store, path: string ): void {
	restorePendingSocialLink( store, path );
	watchPendingSocialLink( store );
}
