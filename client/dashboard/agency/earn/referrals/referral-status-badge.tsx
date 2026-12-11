import { Tooltip } from '@wordpress/components';
import { Badge } from '@wordpress/ui';
import { getReferralDisplayStatus, getReferralStatus } from './lib/get-referral-status';
import type { ReferralApiResponse } from '@automattic/api-core';

export default function ReferralStatusBadge( {
	referral,
}: {
	referral: Pick< ReferralApiResponse, 'status' | 'link_expires_at' >;
} ) {
	const { status, type, description } = getReferralStatus( getReferralDisplayStatus( referral ) );
	const badge = <Badge intent={ type }>{ status }</Badge>;

	if ( ! description ) {
		return badge;
	}

	return <Tooltip text={ description }>{ badge }</Tooltip>;
}
