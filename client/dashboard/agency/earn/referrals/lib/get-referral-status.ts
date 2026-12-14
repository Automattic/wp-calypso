import { __ } from '@wordpress/i18n';
import type { ReferralApiResponse } from '@automattic/api-core';
import type { Badge } from '@wordpress/ui';
import type { ComponentProps } from 'react';

export type ReferralStatusBadgeIntent = NonNullable< ComponentProps< typeof Badge >[ 'intent' ] >;

type ReferralLinkFields = Pick< ReferralApiResponse, 'status' | 'link_expires_at' >;

/**
 * The status to display for a referral order: its API status, or `expired`
 * for a pending one whose emailed payment link has expired. The referral stays
 * pending and payable, so gate actions such as Resend on the API status. A null
 * or missing `link_expires_at` means no expiry is known, not that it expired.
 */
export function getReferralDisplayStatus( referral: ReferralLinkFields, now = Date.now() ): string {
	const isLinkExpired =
		referral.status === 'pending' &&
		typeof referral.link_expires_at === 'number' &&
		referral.link_expires_at * 1000 <= now;
	return isLinkExpired ? 'expired' : referral.status;
}

export function getReferralStatus( status: string ): {
	status: string;
	type: ReferralStatusBadgeIntent;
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
