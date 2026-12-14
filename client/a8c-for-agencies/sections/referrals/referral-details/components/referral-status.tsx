import { Badge } from '@wordpress/ui';
import { ReactNode } from 'react';
import {
	getReferralDisplayStatus,
	getReferralStatus,
} from 'calypso/dashboard/agency/earn/referrals/lib/get-referral-status';
import type { ReferralAPIResponse } from '../../types';

export default function ReferralStatus( {
	referral,
}: {
	referral: ReferralAPIResponse;
} ): ReactNode {
	const { status: statusText, type } = getReferralStatus( getReferralDisplayStatus( referral ) );

	return <Badge intent={ type }>{ statusText }</Badge>;
}
