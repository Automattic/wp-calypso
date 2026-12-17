import { activeAgencyQuery, referralsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { referralRoute } from '../../../../app-a4a/routes/referrals/referral/route';
import type { Referral } from '@automattic/api-core';

export function useReferral(): {
	referral?: Referral;
	agencyId: number;
} {
	const { referralId } = referralRoute.useParams();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const agencyId = agency?.id ?? 0;
	const { data: referrals = [] } = useQuery( referralsQuery( agencyId ) );

	return {
		referral: referrals.find( ( item ) => String( item.id ) === referralId ),
		agencyId,
	};
}
