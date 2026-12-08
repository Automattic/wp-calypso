/**
 * The answers the signup-v3 form collects, and how they map onto the payload
 * the agency signup API already takes (`AgencyDetailsSignupPayload`).
 *
 * Some answers have no field in that payload yet: the ranked goals, what
 * "Other" services means, how the agency uses AI, and the agency logo. They stay in the form until the
 * API can take them.
 */
import type { AgencyDetailsSignupPayload } from '../../types';

export type SignupData = {
	firstName: string;
	lastName: string;
	email: string;
	agencyName: string;
	agencyUrl: string;
	// An uploaded logo (an object URL) or one found from the business URL.
	agencyLogo?: string;
	// What the phone field shows, without the country's dialing code.
	phoneNumber: string;
	// The same number with its dialing code, e.g. "+15555550123".
	phoneNumberFull: string;
	phoneCountryCode: string;
	country: string;
	userType: string;
	agencySize: string;
	managedSites: string;
	servicesOffered: string[];
	// What "Other" means, typed when Other is ticked.
	servicesOther: string;
	// Automattic products already used with clients; "None" means not yet.
	productsOffered: string[];
	// How the agency uses AI today (no API field yet).
	aiUsage: string;
	// The goals, in priority order (first = top).
	challenges: string[];
	challengesOther: string;
};

export const EMPTY_SIGNUP_DATA: SignupData = {
	firstName: '',
	lastName: '',
	email: '',
	agencyName: '',
	agencyUrl: '',
	phoneNumber: '',
	phoneNumberFull: '',
	phoneCountryCode: 'US',
	country: '',
	userType: 'agency_owner',
	agencySize: '1-5',
	managedSites: '1-5',
	servicesOffered: [],
	servicesOther: '',
	productsOffered: [],
	aiUsage: '',
	challenges: [],
	challengesOther: '',
};

/**
 * The payload for `useSubmitSignup`. The address fields the API expects are
 * sent empty, as signup-v2 does. Products already used go in productsOffered;
 * the "plan to offer more" question was dropped, so productsToOffer is empty.
 */
export function toSignupPayload(
	data: SignupData,
	initialSource: string
): AgencyDetailsSignupPayload {
	const hasPhone = !! data.phoneNumber.trim();

	return {
		firstName: data.firstName.trim(),
		lastName: data.lastName.trim(),
		email: data.email.trim(),
		agencyName: data.agencyName.trim(),
		agencyUrl: data.agencyUrl.trim(),
		userType: data.userType,
		agencySize: data.agencySize,
		managedSites: data.managedSites,
		servicesOffered: data.servicesOffered,
		productsOffered: data.productsOffered,
		productsToOffer: [],
		country: data.country,
		city: '',
		line1: '',
		line2: '',
		postalCode: '',
		state: '',
		...( hasPhone
			? {
					phoneNumber: data.phoneNumberFull,
					phone: {
						phoneNumberFull: data.phoneNumberFull,
						phoneNumber: data.phoneNumber,
						countryCode: data.phoneCountryCode,
					},
				}
			: {} ),
		initialSource,
	};
}
