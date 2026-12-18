import { JetpackLicenseFilter } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import { __ } from '@wordpress/i18n';
import { parseDateAsUTC } from '../../../utils/datetime';
import {
	WPCOM_BUSINESS_PLAN_SLUG,
	WPCOM_PERSONAL_PLAN_SLUG,
	WPCOM_PREMIUM_PLAN_SLUG,
} from '../../hosting/utils/wpcom-hosting';
import type { JetpackLicense, WooCommerceLicenseSites } from '@automattic/api-core';

export type LicenseStatus = 'assigned' | 'unassigned' | 'revoked';

export function getLicenseStatus( license: JetpackLicense ): LicenseStatus {
	if ( license.revoked_at ) {
		return 'revoked';
	}
	return license.attached_at ? 'assigned' : 'unassigned';
}

export const getLicenseStatusLabels = (): Record< LicenseStatus, string > => ( {
	assigned: __( 'Assigned' ),
	unassigned: __( 'Unassigned' ),
	revoked: __( 'Revoked' ),
} );

export const LICENSE_STATUS_FILTERS: Record< LicenseStatus, JetpackLicenseFilter > = {
	assigned: JetpackLicenseFilter.Attached,
	unassigned: JetpackLicenseFilter.Detached,
	revoked: JetpackLicenseFilter.Revoked,
};

// The status filter value comes from saved view preferences, so it can be anything.
export function isLicenseStatus( value: unknown ): value is LicenseStatus {
	return typeof value === 'string' && Object.hasOwn( LICENSE_STATUS_FILTERS, value );
}

// Bundle parents and Pressable add-ons are never assigned to a site themselves,
// so the classic list shows no assignment status for them.
export function getLicenseDisplayStatus( license: JetpackLicense ): LicenseStatus | null {
	const status = getLicenseStatus( license );
	if (
		status !== 'revoked' &&
		( isBundleParent( license ) || isPressableAddonLicense( license ) )
	) {
		return null;
	}
	return status;
}

// A bundle's parent license holds the quantity; its child licenses are the
// ones that get assigned to sites. Any quantity means a bundle, except on a Titan
// license, where it is the inbox count of a single subscription.
export function isBundleParent( license: JetpackLicense ): boolean {
	return !! license.quantity && ! isPressableTitanLicense( license );
}

// Standard licenses are owned by a WordPress.com user rather than the agency, so
// the agency cannot assign, download, or revoke them.
export function isPartnerLicense( license: JetpackLicense ): boolean {
	return license.owner_type !== 'user';
}

// WordPress.com hosting licenses create a new site rather than attaching to an existing one.
export function isWpcomHostingLicense( license: JetpackLicense ): boolean {
	return license.license_key.startsWith( 'wpcom-hosting' );
}

// Pressable licenses are managed in Pressable by the agency owner, not per site.
export function isPressableLicense( license: JetpackLicense ): boolean {
	return (
		license.license_key.startsWith( 'pressable-' ) ||
		license.license_key.startsWith( 'jetpack-pressable' )
	);
}

// Add-ons attach to the Pressable plan, so they are never assigned to a site.
export function isPressableAddonLicense( license: JetpackLicense ): boolean {
	return license.license_key.startsWith( 'pressable-addon' );
}

// Titan inboxes belong to a domain rather than a site, and are managed and cancelled in Pressable.
export function isPressableTitanLicense( license: JetpackLicense ): boolean {
	return license.license_key.startsWith( 'pressable-addon-titan-inbox' );
}

// Jetpack CRM extensions are downloaded from a dedicated page rather than the license.
export function isJetpackCrmLicense( license: JetpackLicense ): boolean {
	return isJetpackCrmLicenseKey( license.license_key );
}

export function isJetpackCrmLicenseKey( key: string ): boolean {
	return (
		key.startsWith( 'jetpack-complete' ) ||
		key.startsWith( 'jetpack_complete' ) ||
		key.startsWith( 'jetpack-pro_' ) ||
		key.startsWith( 'jetpack_pro_' ) ||
		key.startsWith( 'jetpack-crm' ) ||
		key.startsWith( 'jetpack_crm' )
	);
}

// An active subscription with auto-renew turned off is already winding down, so
// classic hides Upgrade and Revoke for it.
export function isAutoRenewDisabled( license: JetpackLicense ): boolean {
	const subscription = license.subscription;
	return subscription?.status === 'active' && ! subscription.is_auto_renew_enabled;
}

export type RenewalBadge = 'expired' | 'auto-renew-off' | 'refundable';

export const getRenewalBadgeLabels = (): Record< RenewalBadge, string > => ( {
	expired: __( 'Expired' ),
	'auto-renew-off': __( 'Auto-renew off' ),
	refundable: __( 'Refundable' ),
} );

// A revoked license no longer bills, so its subscription is not shown.
export function getLicenseRenewalDate( license: JetpackLicense ): string | null {
	return license.revoked_at ? null : ( license.subscription?.expiry ?? null );
}

export function getRenewalBadges( license: JetpackLicense ): RenewalBadge[] {
	const subscription = license.subscription;
	if ( ! subscription || license.revoked_at ) {
		return [];
	}
	if ( subscription.status !== 'active' ) {
		return [ 'expired' ];
	}

	const badges: RenewalBadge[] = [];
	if ( ! subscription.is_auto_renew_enabled ) {
		badges.push( 'auto-renew-off' );
	}
	if ( subscription.is_refundable ) {
		badges.push( 'refundable' );
	}
	return badges;
}

// Child licenses of a bundle can only be revoked individually once assigned.
export function isChildLicense( license: JetpackLicense ): boolean {
	return license.parent_license_id !== null;
}

const TRANSFERRED_BADGE_DAYS = 60;

// Extra labels the classic list shows next to the product name.
export function getLicenseTags( license: JetpackLicense ): string[] {
	const tags: string[] = [];

	if ( license.referral ) {
		tags.push( __( 'Referral' ) );
	}
	if ( license.meta?.a4a_is_dev_site === '1' ) {
		tags.push( __( 'Development' ) );
	}
	if ( ! isPartnerLicense( license ) ) {
		tags.push( __( 'Standard license' ) );
	}

	return tags;
}

// The transferred badge only shows for a while after the old subscription ended.
export function isRecentlyTransferred( license: JetpackLicense ): boolean {
	const transferredUntil = license.meta?.a4a_transferred_subscription_expiration;
	if ( ! transferredUntil ) {
		return false;
	}
	const hideAfter = parseDateAsUTC( transferredUntil );
	hideAfter.setDate( hideAfter.getDate() + TRANSFERRED_BADGE_DAYS );
	return new Date() < hideAfter;
}

const getWpcomPlanNames = (): Record< string, string > => ( {
	[ WPCOM_PERSONAL_PLAN_SLUG ]: __( 'WordPress.com Personal' ),
	[ WPCOM_PREMIUM_PLAN_SLUG ]: __( 'WordPress.com Premium' ),
	[ WPCOM_BUSINESS_PLAN_SLUG ]: __( 'WordPress.com Business' ),
} );

// Classic lists every WordPress.com hosting product under one name. With a choice of
// plans each license names its plan, read from the product slug its key starts with,
// since the license's product name doesn't tell the plans apart.
export function getLicenseProductName( license: JetpackLicense ): string {
	if ( ! /^WordPress\.com\b/.test( license.product ) ) {
		return license.product;
	}
	if ( isEnabled( 'a4a/wpcom-plan-choice' ) ) {
		const slug = license.license_key.split( '_' )[ 0 ];
		const planName = getWpcomPlanNames()[ slug ];
		if ( planName ) {
			return planName;
		}
	}
	return __( 'WordPress.com Site' );
}

export function getSiteHostname( siteUrl: string ): string {
	try {
		return new URL( siteUrl ).hostname;
	} catch {
		return siteUrl;
	}
}

// WooCommerce.com can move a Woo extension's subscription to another store, which leaves
// the license's own site URL pointing at the store it was first assigned to. For these
// licenses WooCommerce.com is the source of truth for the site.
export function isWooCommerceSiteLicense( license: JetpackLicense ): boolean {
	return (
		license.license_key.startsWith( 'woocommerce-' ) &&
		!! license.attached_at &&
		! license.revoked_at
	);
}

/**
 * Points each Woo license at the store WooCommerce.com has it on. While that lookup is in
 * flight the site is unknown rather than the possibly stale one, so nothing links to the
 * wrong store; the license's own URL is only kept when WooCommerce.com can't tell us.
 */
export function withWooCommerceSites(
	licenses: JetpackLicense[],
	wooCommerceSites: WooCommerceLicenseSites | undefined,
	isLoadingWooCommerceSites: boolean
): JetpackLicense[] {
	return licenses.map( ( license ) => {
		if ( ! isWooCommerceSiteLicense( license ) ) {
			return license;
		}
		if ( isLoadingWooCommerceSites ) {
			return { ...license, siteurl: null };
		}
		const siteUrl = wooCommerceSites?.[ license.license_id ]?.site_url;
		return siteUrl ? { ...license, siteurl: siteUrl } : license;
	} );
}
