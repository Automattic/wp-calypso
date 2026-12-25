/**
 * A client an agency refers for hosting, as the referral endpoints take it.
 * `state` is only accepted for the US, Canada and Australia.
 */
export interface AgencyHostingReferral {
	company_name: string;
	address: string;
	country_code: string;
	state: string;
	city: string;
	zip: string;
	first_name: string;
	last_name: string;
	title: string;
	phone: string;
	email: string;
	website: string;
	opportunity_description: string;
}

export interface AgencyVipPartnerOpportunity extends AgencyHostingReferral {
	lead_type: string;
	is_rfp: boolean;
}

export interface AgencyHostingReferralResponse {
	status: string;
	message: string;
}
