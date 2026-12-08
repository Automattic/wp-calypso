import { EMPTY_SIGNUP_DATA, toSignupPayload } from '../signup-data';
import type { SignupData } from '../signup-data';

const answers: SignupData = {
	...EMPTY_SIGNUP_DATA,
	firstName: ' Jamie ',
	lastName: 'Rivera',
	email: 'jamie@bigredjelly.com ',
	agencyName: 'Big Red Jelly',
	agencyUrl: ' bigredjelly.com',
	country: 'US',
	userType: 'developer_at_agency',
	agencySize: '6-10',
	managedSites: '21-50',
	servicesOffered: [ 'ecommerce_development', 'other' ],
	servicesOther: 'Accessibility audits',
	productsOffered: [ 'WooCommerce', 'Jetpack' ],
	aiUsage: 'exploring',
	challenges: [ 'better_hosting', 'more_leads' ],
};

describe( 'toSignupPayload', () => {
	it( 'maps the answers onto the agency signup payload, trimmed', () => {
		expect( toSignupPayload( answers, 'Signup V3 Flow' ) ).toEqual( {
			firstName: 'Jamie',
			lastName: 'Rivera',
			email: 'jamie@bigredjelly.com',
			agencyName: 'Big Red Jelly',
			agencyUrl: 'bigredjelly.com',
			userType: 'developer_at_agency',
			agencySize: '6-10',
			managedSites: '21-50',
			servicesOffered: [ 'ecommerce_development', 'other' ],
			productsOffered: [ 'WooCommerce', 'Jetpack' ],
			productsToOffer: [],
			country: 'US',
			city: '',
			line1: '',
			line2: '',
			postalCode: '',
			state: '',
			initialSource: 'Signup V3 Flow',
		} );
	} );

	it( 'sends the phone number with its dialing code when there is one', () => {
		const payload = toSignupPayload(
			{
				...answers,
				phoneNumber: '555 555 0123',
				phoneNumberFull: '+15555550123',
				phoneCountryCode: 'US',
			},
			'Signup V3 Flow'
		);

		expect( payload.phoneNumber ).toBe( '+15555550123' );
		expect( payload.phone ).toEqual( {
			phoneNumberFull: '+15555550123',
			phoneNumber: '555 555 0123',
			countryCode: 'US',
		} );
	} );

	it( 'leaves the phone out when none was given', () => {
		const payload = toSignupPayload( answers, 'Signup V3 Flow' );

		expect( payload ).not.toHaveProperty( 'phoneNumber' );
		expect( payload ).not.toHaveProperty( 'phone' );
	} );
} );
