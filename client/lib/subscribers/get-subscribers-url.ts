import { getCalypsoUrl } from '@automattic/calypso-url';
import {
	hasNewsletterSubscribersPage as siteHasNewsletterSubscribersPage,
	newsletterAdminUrl,
} from '@automattic/newsletter-urls';
import getRawSite from 'calypso/state/selectors/get-raw-site';
import {
	getSiteAdminUrl,
	getSiteOption,
	getSiteSlug,
	hasJetpackActivePlugins,
	isJetpackSite,
} from 'calypso/state/sites/selectors';
import type { NewsletterAdminUrlOptions } from '@automattic/newsletter-urls';
import type { AppState } from 'calypso/types';

/** Both the wp-admin Newsletter page and the Jetpack Cloud list open their Add subscribers
 * modal from this hash. */
export const ADD_SUBSCRIBERS_HASH = '#add-subscribers';

interface SiteFallback {
	/** Site URL to build wp-admin from when the site's admin URL isn't in state. */
	fallbackSiteUrl?: string;
}

interface SubscribersUrlOptions extends SiteFallback {
	/** Opens this subscriber's details instead of the list. */
	subscriptionId?: number | null;
	/** The subscriber's WordPress.com user id, absent for email-only subscribers. */
	userId?: number | null;
	/** Opens the Add subscribers modal on arrival. */
	addSubscribers?: boolean;
}

function isWpcomHostedSite( site: ReturnType< typeof getRawSite > ): boolean {
	return Boolean(
		site?.options?.is_wpcom_simple ||
		site?.is_wpcom_atomic ||
		site?.options?.is_wpcom_atomic ||
		site?.is_wpcom_flex ||
		site?.is_garden
	);
}

/**
 * Whether the site is a self-hosted Jetpack site rather than hosted on WordPress.com
 * (Simple, Atomic, Flex, or Garden).
 */
export function isSelfHostedJetpackSite( state: AppState, siteId: number | null ): boolean {
	const site = getRawSite( state, siteId );
	if ( ! site || isWpcomHostedSite( site ) ) {
		return false;
	}

	return Boolean( isJetpackSite( state, siteId, { treatAtomicAsJetpackSite: false } ) );
}

function isSelfHostedWithoutJetpackPlugin( site: ReturnType< typeof getRawSite > ): boolean {
	return Boolean( site?.jetpack_connection && ! site.jetpack && ! isWpcomHostedSite( site ) );
}

function isDisconnectedSelfHostedSite( state: AppState, siteId: number | null ): boolean {
	const site = getRawSite( state, siteId );
	return isSelfHostedWithoutJetpackPlugin( site ) && ! hasJetpackActivePlugins( site );
}

/**
 * Whether the site manages subscribers on the wp-admin Newsletter page rather than on
 * Calypso or Jetpack Cloud.
 */
export function hasNewsletterSubscribersPage( state: AppState, siteId: number | null ): boolean {
	if ( ! siteId ) {
		return true;
	}

	if ( isSelfHostedWithoutJetpackPlugin( getRawSite( state, siteId ) ) ) {
		return false;
	}

	return siteHasNewsletterSubscribersPage( {
		isSelfHostedJetpack: !! isJetpackSite( state, siteId, { treatAtomicAsJetpackSite: false } ),
		jetpackVersion: getSiteOption( state, siteId, 'jetpack_version' ) as string | undefined,
	} );
}

/**
 * A link into the site's wp-admin Newsletter page.
 * @returns The URL, or null when the site's wp-admin location is unknown.
 */
export function getNewsletterPageUrl(
	state: AppState,
	siteId: number | null,
	{ fallbackSiteUrl, ...options }: NewsletterAdminUrlOptions & SiteFallback
): string | null {
	const adminUrl =
		getSiteAdminUrl( state, siteId ) ??
		( fallbackSiteUrl ? `${ fallbackSiteUrl }/wp-admin/` : null );

	return adminUrl ? newsletterAdminUrl( adminUrl, options ) : null;
}

/**
 * Where to send someone to manage a site's subscribers, or one subscriber's details.
 */
export function getSubscribersUrl(
	state: AppState,
	siteId: number | null,
	{ subscriptionId, userId, addSubscribers, fallbackSiteUrl }: SubscribersUrlOptions = {}
): string {
	const hash = addSubscribers ? ADD_SUBSCRIBERS_HASH : '';

	if ( hasNewsletterSubscribersPage( state, siteId ) ) {
		const url = getNewsletterPageUrl( state, siteId, {
			tab: 'subscribers',
			subscriber: subscriptionId ?? undefined,
			user: userId ?? undefined,
			fallbackSiteUrl,
		} );

		if ( url ) {
			return `${ url }${ hash }`;
		}

		// Nothing in state says where this site's wp-admin lives. The Calypso route is kept
		// as a redirect target for exactly this, and for links sent before the move.
		// `getCalypsoUrl` honours the `calypso_origin` query arg, so a link built from
		// wp-admin in a dev or testing context goes back to the Calypso that sent the user.
		return `${ getCalypsoUrl(
			`/subscribers/${ getSiteSlug( state, siteId ) ?? '' }${
				subscriptionId ? `/${ subscriptionId }` : ''
			}`
		) }${ hash }`;
	}

	const slug = getSiteSlug( state, siteId ) ?? '';
	const path = `/subscribers/${ slug }${ subscriptionId ? `/${ subscriptionId }` : '' }`;

	if ( isDisconnectedSelfHostedSite( state, siteId ) ) {
		return `${ getCalypsoUrl( path ) }${ hash }`;
	}

	return `https://cloud.jetpack.com${ path }${ hash }`;
}
