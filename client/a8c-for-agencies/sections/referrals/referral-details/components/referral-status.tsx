import ReferralStatusBadge from 'calypso/dashboard/agency/earn/referrals/referral-status-badge';
import type { ReferralAPIResponse } from '../../types';

export default function ReferralStatus( { referral }: { referral: ReferralAPIResponse } ) {
	return <ReferralStatusBadge referral={ referral } />;
}
