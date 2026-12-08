/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import SignupForm from '../signup-form';

const submitSignup = vi.fn();
const signupContext = vi.hoisted( () => ( { current: null as null | Record< string, unknown > } ) );
const formUtils = vi.hoisted( () => ( {
	isSiteActive: vi.fn(),
	isAgencyUrlExists: vi.fn(),
	isDeniedNonUniqueDomain: vi.fn(),
} ) );

vi.mock(
	'calypso/a8c-for-agencies/sections/signup/signup-v2/components/multi-step-form/hooks/use-submit-signup',
	() => ( { __esModule: true, default: () => submitSignup } )
);

vi.mock( 'calypso/a8c-for-agencies/components/form/utils', () => formUtils );

vi.mock( 'calypso/a8c-for-agencies/sections/signup/hooks/use-acquisition-props', () => ( {
	__esModule: true,
	default: () => ( {} ),
} ) );

vi.mock( '../hooks/use-signup-context', () => ( {
	__esModule: true,
	default: () => signupContext.current,
} ) );

vi.mock(
	'calypso/a8c-for-agencies/sections/signup/agency-details-form/hooks/use-countries-and-states',
	() => ( {
		useCountriesAndStates: () => ( {
			countryOptions: [
				{ value: 'US', label: 'United States' },
				{ value: 'NZ', label: 'New Zealand' },
			],
		} ),
	} )
);

vi.mock(
	'calypso/jetpack-cloud/sections/agency-dashboard/downtime-monitoring/contact-editor/hooks',
	() => ( { useGetSupportedSMSCountries: () => [] } )
);

// The IP lookup says New Zealand, so the location starts filled in.
vi.mock( 'calypso/data/geo/use-geolocation-query', () => ( {
	useGeoLocationQuery: () => ( { data: { country_short: 'nz' } } ),
} ) );

vi.mock( 'calypso/components/data/query-countries/sms', () => ( {
	__esModule: true,
	default: () => null,
} ) );

async function fillAboutYou( user: ReturnType< typeof userEvent.setup > ) {
	await user.type( screen.getByRole( 'textbox', { name: 'First name' } ), 'Jamie' );
	await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'Rivera' );
	await user.type( screen.getByRole( 'textbox', { name: 'Work email' } ), 'jamie@bigredjelly.com' );
	await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
	await screen.findByRole( 'heading', { name: 'Now, tell us about your agency' } );
}

async function fillAgency( user: ReturnType< typeof userEvent.setup > ) {
	await user.type( screen.getByRole( 'textbox', { name: 'Agency name' } ), 'Big Red Jelly' );
	await user.type( screen.getByRole( 'textbox', { name: 'Business URL' } ), 'bigredjelly.com' );
	await user.selectOptions( screen.getByRole( 'combobox', { name: 'Agency location' } ), 'NZ' );
	await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
}

async function fillServices( user: ReturnType< typeof userEvent.setup > ) {
	await screen.findByRole( 'heading', { name: 'What does your agency do?' } );
	await user.click( screen.getByRole( 'checkbox', { name: 'Ecommerce' } ) );
	await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
}

describe( 'SignupForm', () => {
	beforeEach( () => {
		submitSignup.mockReset();
		formUtils.isSiteActive.mockResolvedValue( true );
		formUtils.isAgencyUrlExists.mockResolvedValue( false );
		formUtils.isDeniedNonUniqueDomain.mockReturnValue( false );
		signupContext.current = null;
	} );

	it( 'asks for the required details before moving on', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( "First name can't be empty" ) ).toBeVisible();
		expect( screen.getByText( "Last name can't be empty" ) ).toBeVisible();
		expect( screen.getByText( "Email address can't be empty" ) ).toBeVisible();
		expect( screen.getByRole( 'heading', { name: 'First, tell us about you' } ) ).toBeVisible();
	} );

	it( 'checks that the business URL is a live site', async () => {
		const user = userEvent.setup();
		formUtils.isSiteActive.mockResolvedValue( false );
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );

		expect( await screen.findByText( /Please enter a valid site URL/ ) ).toBeVisible();
		expect(
			screen.getByRole( 'heading', { name: 'Now, tell us about your agency' } )
		).toBeVisible();
	} );

	it( 'submits all four steps as one signup, goals in the order picked', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );
		await fillServices( user );
		await screen.findByRole( 'heading', { name: 'What are your goals?' } );

		await user.click( screen.getByRole( 'button', { name: /I need better hosting/ } ) );
		await user.click( screen.getByRole( 'button', { name: /I need more leads/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( submitSignup ).toHaveBeenCalledTimes( 1 );
		expect( submitSignup ).toHaveBeenCalledWith(
			expect.objectContaining( {
				firstName: 'Jamie',
				lastName: 'Rivera',
				email: 'jamie@bigredjelly.com',
				agencyName: 'Big Red Jelly',
				agencyUrl: 'bigredjelly.com',
				country: 'NZ',
				userType: 'agency_owner',
				servicesOffered: [ 'ecommerce_development' ],
				productsOffered: [],
				initialSource: 'Signup V3 Flow',
			} )
		);
	} );

	it( 'can submit again after a failed attempt', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );
		await fillServices( user );
		await screen.findByRole( 'heading', { name: 'What are your goals?' } );
		await user.click( screen.getByRole( 'button', { name: /I need more leads/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( submitSignup ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'turns away social profiles as the business URL', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await user.type( screen.getByRole( 'textbox', { name: 'Agency name' } ), 'Big Red Jelly' );
		await user.type(
			screen.getByRole( 'textbox', { name: 'Business URL' } ),
			'facebook.com/bigredjelly'
		);
		await user.selectOptions( screen.getByRole( 'combobox', { name: 'Agency location' } ), 'NZ' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( await screen.findByText( /Please enter a valid site URL/ ) ).toBeVisible();
	} );

	it( 'lets Automatticians skip HubSpot and bypass the duplicate check', async () => {
		const user = userEvent.setup();
		signupContext.current = {
			is_automattician: true,
			is_proxied: false,
			non_unique_domains: [],
		};
		formUtils.isAgencyUrlExists.mockResolvedValue( true );
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );
		await user.click( await screen.findByRole( 'button', { name: 'Create anyway' } ) );
		await fillServices( user );
		await screen.findByRole( 'heading', { name: 'What are your goals?' } );
		await user.click( screen.getByRole( 'button', { name: /I need more leads/ } ) );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( submitSignup ).toHaveBeenCalledWith(
			expect.objectContaining( { skip_hubspot: true, bypass_duplicate_check: true } )
		);
	} );

	it( 'preselects the agency location from the IP lookup', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		expect( await screen.findByRole( 'combobox', { name: 'Agency location' } ) ).toHaveValue(
			'NZ'
		);
	} );

	it( 'caps the goals at three picks', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );
		await fillServices( user );
		await screen.findByRole( 'heading', { name: 'What are your goals?' } );
		await user.click( screen.getByRole( 'button', { name: /I need more leads/ } ) );
		await user.click( screen.getByRole( 'button', { name: /recurring revenue/ } ) );
		await user.click( screen.getByRole( 'button', { name: /better hosting/ } ) );

		expect( screen.getByRole( 'button', { name: /optimize my operations/ } ) ).toBeDisabled();
		await user.click( screen.getByRole( 'button', { name: /better hosting/ } ) );
		expect( screen.getByRole( 'button', { name: /optimize my operations/ } ) ).toBeEnabled();
	} );

	it( 'needs at least one goal', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );
		await fillServices( user );
		await screen.findByRole( 'heading', { name: 'What are your goals?' } );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );

		expect( screen.getByRole( 'alert' ) ).toHaveTextContent( 'Select at least one goal' );
		expect( submitSignup ).not.toHaveBeenCalled();
	} );

	it( 'keeps the answers when going back from the step header', async () => {
		const user = userEvent.setup();
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await user.type( screen.getByRole( 'textbox', { name: 'Agency name' } ), 'Big Red Jelly' );
		await user.click( screen.getByRole( 'button', { name: /About you/ } ) );

		expect( screen.getByRole( 'textbox', { name: 'First name' } ) ).toHaveValue( 'Jamie' );
		await user.click( screen.getByRole( 'button', { name: 'Continue' } ) );
		expect( await screen.findByRole( 'textbox', { name: 'Agency name' } ) ).toHaveValue(
			'Big Red Jelly'
		);
	} );

	it( 'stops when the agency may already exist', async () => {
		const user = userEvent.setup();
		formUtils.isAgencyUrlExists.mockResolvedValue( true );
		renderWithProvider( <SignupForm /> );

		await fillAboutYou( user );
		await fillAgency( user );

		expect(
			await screen.findByRole( 'dialog', { name: 'Your agency may already be here' } )
		).toBeVisible();
		await user.click( screen.getByRole( 'button', { name: 'Go back' } ) );

		await waitFor( () => expect( screen.queryByRole( 'dialog' ) ).not.toBeInTheDocument() );
		expect(
			screen.getByRole( 'heading', { name: 'Now, tell us about your agency' } )
		).toBeVisible();
		expect( submitSignup ).not.toHaveBeenCalled();
	} );
} );
