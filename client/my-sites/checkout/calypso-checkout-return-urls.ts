import { isAllowedA4ADashboardHostname } from 'calypso/dashboard/app-a4a/routing';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

/**
 * Whether the checkout runs on a host that does not serve the pending page, so
 * the pending page has to be reached on WordPress.com. That is every Automattic
 * for Agencies checkout except the one served from the agency dashboard's own
 * address, which serves `/checkout/*` itself.
 */
export function isExternalA4ACheckout(
	sitelessCheckoutType: SitelessCheckoutType | undefined,
	hostname: string | undefined = typeof window !== 'undefined'
		? window.location.hostname
		: undefined
): boolean {
	return sitelessCheckoutType === 'a4a' && ! isAllowedA4ADashboardHostname( hostname );
}

/**
 * Returns the address of the Calypso page checkout is on, for the
 * `getCheckoutUrl` that a Calypso host gives checkout.
 */
export function getCalypsoCheckoutUrl(): string {
	return window.location.href;
}

/**
 * Returns the `pendingPageOrigin` that a Calypso host gives checkout: `null`,
 * because Calypso serves the pending page itself, except where
 * `isExternalA4ACheckout()` says it doesn't.
 */
export function getCalypsoPendingPageOrigin(
	sitelessCheckoutType: SitelessCheckoutType | undefined
): string | null {
	return isExternalA4ACheckout( sitelessCheckoutType ) ? 'https://wordpress.com' : null;
}
