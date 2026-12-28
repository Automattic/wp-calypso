import {
	submitAgencyPressablePremiumPlanReferral,
	submitAgencyVipPartnerOpportunity,
} from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import type { AgencyHostingReferral, AgencyVipPartnerOpportunity } from '@automattic/api-core';

export const agencyVipPartnerOpportunityMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-vip-opp-submit' },
		mutationFn: ( referral: AgencyVipPartnerOpportunity ) =>
			submitAgencyVipPartnerOpportunity( agencyId, referral ),
	} );

export const agencyPressablePremiumPlanReferralMutation = ( agencyId: number ) =>
	mutationOptions( {
		meta: { statId: 'agcy-press-prem-submit' },
		mutationFn: ( referral: AgencyHostingReferral ) =>
			submitAgencyPressablePremiumPlanReferral( agencyId, referral ),
	} );
