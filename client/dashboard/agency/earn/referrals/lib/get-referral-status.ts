import { __ } from '@wordpress/i18n';
import type { ReferralApiResponse } from '@automattic/api-core';
import type { Badge } from '@wordpress/ui';
import type { ComponentProps } from 'react';

export type ReferralStatusBadgeIntent = NonNullable< ComponentProps< typeof Badge >[ 'intent' ] >;

type ReferralLinkFields = Pick< ReferralApiResponse, 'status' | 'link_expires_at' >;

/**
 * Whether the payment link emailed for a pending referral has expired. The
 * referral itself stays pending and payable; only the emailed link is dead.
 * A null or missing expiry means none is known, not that it expired.
 */
export function isReferralLinkExpired( referral: ReferralLinkFields, now = Date.now() ): boolean {
	return (
		referral.status === 'pending' &&
		typeof referral.link_expires_at === 'number' &&
		referral.link_expires_at * 1000 < now
	);
}

/**
 * The status to display for a referral order: its API status, or `expired`
 * for a pending one whose emailed link has expired. Gate actions such as
 * Resend on the API status, not on this.
 */
export function getReferralDisplayStatus( referral: ReferralLinkFields, now = Date.now() ): string {
	return isReferralLinkExpired( referral, now ) ? 'expired' : referral.status;
}

export function getReferralStatus( status: string ): {
	status: string;
	type: ReferralStatusBadgeIntent;
	description?: string;
} {
	switch ( status ) {
		case 'active':
			return {
				status: __( 'Active' ),
				type: 'stable',
			};
		case 'expired':
			return {
				status: __( 'Expired' ),
				type: 'informational',
				description: __(
					'The payment link sent to your client has expired. Resend it to send a new link.'
				),
			};
		case 'pending':
			return {
				status: __( 'Pending' ),
				type: 'medium',
			};
		case 'canceled':
			return {
				status: __( 'Canceled' ),
				type: 'informational',
			};
		case 'error':
			return {
				status: __( 'Error' ),
				type: 'high',
			};
		case 'archived':
			return {
				status: __( 'Archived' ),
				type: 'draft',
			};
		default:
			return {
				status: __( 'Mixed' ),
				type: 'medium',
			};
	}
}
