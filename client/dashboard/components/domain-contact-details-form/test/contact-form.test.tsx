/**
 * @vitest-environment jsdom
 */
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render, renderLoaded } from '../../../test-utils';
import ContactForm from '../contact-form';
import type { DomainContactDetails } from '@automattic/api-core';

type ContactFormProps = React.ComponentProps< typeof ContactForm >;

const frIndividualContact: DomainContactDetails = {
	firstName: 'Marie',
	lastName: 'Merceron',
	organization: '',
	email: 'marie@example.com',
	phone: '+33.612345678',
	countryCode: 'FR',
	address1: '1 rue de la Paix',
	address2: '',
	city: 'Paris',
	state: '',
	postalCode: '75001',
	fax: '',
	optOutTransferLock: false,
	extra: { fr: { registrantType: 'individual' } },
};

const automatticAgreement = [
	{
		url: 'https://wordpress.com/automattic-domain-name-registration-agreement/',
		title: 'Domain Registration Agreement',
	},
];

const alwaysValid = vi.fn( () =>
	Promise.resolve( { success: true } )
) as unknown as ContactFormProps[ 'validate' ];

const caContact: DomainContactDetails = {
	...frIndividualContact,
	phone: '+1.7805550123',
	countryCode: 'CA',
	city: 'Grande Prairie',
	state: 'AB',
	postalCode: 'T8V 7S1',
	extra: {},
};

// Canada has 13 provinces and territories, so DataForm renders the State field
// as a combobox, as it does in production.
const caProvinces = [
	{ code: 'AB', name: 'Alberta' },
	{ code: 'BC', name: 'British Columbia' },
	{ code: 'MB', name: 'Manitoba' },
	{ code: 'NB', name: 'New Brunswick' },
	{ code: 'NL', name: 'Newfoundland and Labrador' },
	{ code: 'NT', name: 'Northwest Territories' },
	{ code: 'NS', name: 'Nova Scotia' },
	{ code: 'NU', name: 'Nunavut' },
	{ code: 'ON', name: 'Ontario' },
	{ code: 'PE', name: 'Prince Edward Island' },
	{ code: 'QC', name: 'Quebec' },
	{ code: 'SK', name: 'Saskatchewan' },
	{ code: 'YT', name: 'Yukon' },
];

// Fewer than 10 entries, which DataForm would render as a select by default.
const auStates = [
	{ code: 'ACT', name: 'Australian Capital Territory' },
	{ code: 'NSW', name: 'New South Wales' },
	{ code: 'NT', name: 'Northern Territory' },
	{ code: 'QLD', name: 'Queensland' },
	{ code: 'SA', name: 'South Australia' },
	{ code: 'TAS', name: 'Tasmania' },
	{ code: 'VIC', name: 'Victoria' },
	{ code: 'WA', name: 'Western Australia' },
];

function validateWith(
	getMessages: ( item: DomainContactDetails ) => Record< string, string[] > | null
) {
	return vi.fn( ( item: DomainContactDetails ) => {
		const messages = getMessages( item );
		return Promise.resolve( messages ? { success: false, messages } : { success: true } );
	} ) as unknown as ContactFormProps[ 'validate' ];
}

// The form waits 800 ms before it validates, starting when it mounts, so it has to mount with fake
// timers to skip that. Loading its data needs real ones, so load that first.
async function renderWithFakeTimers( ui: React.ReactElement ) {
	const { queryClient, unmount } = await renderLoaded( ui );
	unmount();
	vi.useFakeTimers();
	// Testing Library only advances fake timers while it waits if it finds a global `jest`.
	vi.stubGlobal( 'jest', { advanceTimersByTime: vi.advanceTimersByTime } );
	await act( async () => {
		render( ui, { queryClient } );
	} );
}

describe( '<ContactForm>', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com:443' )
			.persist()
			.get( ( uri ) => uri.startsWith( '/rest/v1.1/domains/supported-countries' ) )
			.reply( 200, [
				{ code: 'FR', name: 'France' },
				{ code: 'CA', name: 'Canada' },
				{ code: 'IE', name: 'Ireland' },
				{ code: 'NZ', name: 'New Zealand' },
				{ code: 'AU', name: 'Australia' },
			] )
			.get( ( uri ) => uri.startsWith( '/rest/v1.1/domains/supported-states/CA' ) )
			.reply( 200, caProvinces )
			.get( ( uri ) => uri.startsWith( '/rest/v1.1/domains/supported-states/AU' ) )
			.reply( 200, auStates )
			.get( ( uri ) => uri.startsWith( '/rest/v1.1/domains/supported-states/' ) )
			.reply( 200, [] )
			.get( ( uri ) => uri.startsWith( '/rest/v1.1/meta/sms-country-codes/' ) )
			.reply( 200, [
				{ code: 'FR', country_name: 'France', name: 'France (+33)', numeric_code: '+33' },
			] );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	} );

	test( 'clears a state that does not belong to the selected country instead of substituting one', async () => {
		const user = userEvent.setup();
		await renderLoaded(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					countryCode: 'CA',
					city: 'Grande Prairie',
					state: 'XX',
					postalCode: 'T8V 7S1',
					extra: {},
				} }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const provinceSelect = await screen.findByRole( 'combobox', { name: /^Select Province/ } );
		expect( provinceSelect ).toHaveValue( '' );

		await user.click( provinceSelect );
		expect( await screen.findByRole( 'option', { name: 'Alberta' } ) ).toBeVisible();
	} );

	test( 'does not submit a stored state for a country whose form hides the state field', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const onSubmit = vi.fn();

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					countryCode: 'IE',
					phone: '+353.11234567',
					city: 'Galway',
					state: 'Galway',
					postalCode: 'A65 F4E2',
					extra: {},
				} }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ onSubmit }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		await user.type( await screen.findByRole( 'textbox', { name: 'City' } ), 'x' );
		await waitFor( () => expect( save ).toBeEnabled() );
		await user.click( save );

		expect( onSubmit ).toHaveBeenCalledWith(
			expect.objectContaining( { city: 'Galwayx', state: '' } )
		);
	} );

	test( 'shows the legal owner notice below the organization field', async () => {
		await renderLoaded(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		expect(
			await screen.findByRole( 'textbox', { name: 'Organization (Optional)' } )
		).toBeVisible();
		expect(
			screen.getByText(
				/the listed organization will be considered the legal domain owner and that this information will be publicly visible/
			)
		).toBeVisible();
	} );

	test( 'shows the verification notice below the email field', async () => {
		await renderLoaded(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		expect( await screen.findByRole( 'textbox', { name: 'Email' } ) ).toBeVisible();
		expect( screen.getByText( /send a verification email to this address/ ) ).toBeVisible();
		expect( await screen.findByRole( 'link', { name: 'Learn more' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/support/domains/update-contact-information/#verify-your-domain-contact-information'
		);
		expect( screen.queryByRole( 'link', { name: /^ICANN/ } ) ).not.toBeInTheDocument();
	} );

	test( 'does not validate the contact details after it unmounts', async () => {
		vi.useFakeTimers( { shouldAdvanceTime: true } );
		const validate = vi.fn( () =>
			Promise.resolve( { success: true } )
		) as unknown as ContactFormProps[ 'validate' ];
		const { unmount } = render(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);
		expect( await screen.findByRole( 'textbox', { name: 'Email' } ) ).toBeVisible();

		unmount();
		await vi.advanceTimersByTimeAsync( 1000 );

		expect( validate ).not.toHaveBeenCalled();
	} );

	test( 'shows the section title above the form when given', async () => {
		await renderLoaded(
			<ContactForm
				title="Contact details"
				initialData={ frIndividualContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		expect( await screen.findByRole( 'heading', { name: 'Contact details' } ) ).toBeVisible();
	} );

	test( 'lifts the .fr individual organization error once the registrant becomes an organization', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );

		// An individual typing an organization back in is blocked.
		await user.type(
			await screen.findByRole( 'textbox', { name: 'Organization (Optional)' } ),
			'Acme'
		);
		expect(
			await screen.findByText( /An individual \.fr registrant cannot have an organization/ )
		).toBeVisible();
		expect( save ).toBeDisabled();

		// Resolving it from the other side — the registrant type, not the
		// organization — must lift the error even though the organization value
		// itself is untouched.
		await user.selectOptions(
			screen.getByRole( 'combobox', { name: "Who's this domain for?" } ),
			'organization'
		);

		await waitFor( () => {
			expect(
				screen.queryByText( /An individual \.fr registrant cannot have an organization/ )
			).not.toBeInTheDocument();
			expect( save ).toBeEnabled();
		} );
	} );

	test( 'requires an organization name once the .fr registrant becomes an organization', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.selectOptions( registrantType, 'organization' );

		expect( await screen.findByRole( 'textbox', { name: 'Organization' } ) ).toBeVisible();
		expect(
			await screen.findByText( /Enter the name of the company or organization/ )
		).toBeVisible();
		expect( save ).toBeDisabled();

		await user.type( screen.getByRole( 'textbox', { name: 'Organization' } ), 'Acme' );

		await waitFor(
			() => {
				expect(
					screen.queryByText( /Enter the name of the company or organization/ )
				).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );

	test( 'lifts the .fr organization requirement once the registrant becomes an individual', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		// Typing and clearing the organization while it is required records a
		// `required` failure against it, which must not outlive the requirement.
		await user.selectOptions( registrantType, 'organization' );
		const organization = await screen.findByRole( 'textbox', { name: 'Organization' } );
		await user.type( organization, 'Acme' );
		await user.clear( organization );
		await user.selectOptions( registrantType, 'individual' );
		// Back where it started, the form is no longer dirty; edit something else.
		await user.type( screen.getByRole( 'textbox', { name: 'First name' } ), 'x' );

		expect(
			await screen.findByRole( 'textbox', { name: 'Organization (Optional)' } )
		).toBeVisible();
		await waitFor(
			() => {
				expect(
					screen.queryByText( /Enter the name of the company or organization/ )
				).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );

	// Regression test for DOMENG-1172: the registry rejects address lines shorter
	// than two characters, so the form must catch them before submission.
	test( 'blocks saving when a required address line is a single character', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const address1 = await screen.findByRole( 'textbox', { name: 'Address' } );

		await user.clear( address1 );
		await user.type( address1, 'a' );
		// Blur the field so its validation message is revealed.
		await user.tab();

		expect( await screen.findByText( 'Value is too short.' ) ).toBeVisible();
		await waitFor( () => expect( save ).toBeDisabled() );

		await user.type( address1, 'b' );

		await waitFor( () => {
			expect( screen.queryByText( 'Value is too short.' ) ).not.toBeInTheDocument();
			expect( save ).toBeEnabled();
		} );
	} );

	// The second address line is optional, so an empty value must stay valid while
	// a single character is still rejected. Start from a non-empty line 2 so that
	// clearing it is still an edit (Save is gated on the form being dirty).
	test( 'keeps an empty second address line valid but rejects a single character', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ { ...frIndividualContact, address2: 'Second floor' } }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const address2 = await screen.findByRole( 'textbox', { name: /Address line 2/ } );

		await user.clear( address2 );
		await user.type( address2, 'a' );
		// Blur the field so its validation message is revealed.
		await user.tab();

		expect( await screen.findByText( 'Value is too short.' ) ).toBeVisible();
		await waitFor( () => expect( save ).toBeDisabled() );

		// Clearing it back to empty is valid — the field is optional — so saving is
		// unblocked even though line 2 is now blank.
		await user.clear( address2 );

		await waitFor( () => {
			expect( screen.queryByText( 'Value is too short.' ) ).not.toBeInTheDocument();
			expect( save ).toBeEnabled();
		} );
	} );

	test( 'links the single agreement it is given by its title from the consent paragraph', async () => {
		await renderLoaded(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.de' ] }
				agreements={ [
					{
						url: 'https://www.centralnicreseller.com/en/registration-agreement',
						title: 'CentralNic Reseller Registration Agreement',
					},
				] }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		expect( await screen.findByText( /you agree to the applicable/ ) ).toBeVisible();
		expect(
			screen.getByRole( 'link', {
				name: ( name ) => name.startsWith( 'CentralNic Reseller Registration Agreement' ),
			} )
		).toHaveAttribute( 'href', 'https://www.centralnicreseller.com/en/registration-agreement' );
	} );

	test( 'lists one link per agreement when it is given several', async () => {
		const agreements = [
			{
				url: 'https://www.denic.de/fileadmin/public/documents/DENIC-Domainbedingungen_EN.pdf',
				title: '.de Terms and Conditions',
			},
			{
				url: 'https://www.centralnicreseller.com/en/terms-conditions',
				title: 'CentralNic Reseller Terms and Conditions',
			},
			{
				url: 'https://www.centralnicreseller.com/en/registration-agreement',
				title: 'CentralNic Reseller Registration Agreement',
			},
		];

		await renderLoaded(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.de' ] }
				agreements={ agreements }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		expect( await screen.findByText( /you agree to the agreements listed below/ ) ).toBeVisible();
		for ( const agreement of agreements ) {
			const link = screen.getByRole( 'link', {
				name: ( name ) => name.startsWith( agreement.title ),
			} );
			expect( link ).toHaveAttribute( 'href', agreement.url );
			expect( link ).toHaveAttribute( 'target', '_blank' );
		}
	} );

	// Regression tests for DOMENG-1463: an error the validation response reports
	// for a field inside a row must reach that field's control, even when the
	// user changed a different field.
	test( 'shows a server error for the State field after another field changes', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = validateWith( ( item ) =>
			item.address1 === caContact.address1 ? null : { state: [ 'Bad state' ] }
		);

		await renderWithFakeTimers(
			<ContactForm
				initialData={ caContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		// Let the initial validation finish first. Otherwise the State field's own
		// validator receives the error and the test does not reach the merge.
		await waitFor( () => expect( validate ).toHaveBeenCalled(), { timeout: 3000 } );
		await user.type( await screen.findByRole( 'textbox', { name: 'Address' } ), 'x' );

		expect( await screen.findByText( 'Bad state', {}, { timeout: 3000 } ) ).toBeVisible();
		expect( save ).toBeDisabled();
	} );

	test( 'shows a server error for the first name after another field changes', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = validateWith( ( item ) =>
			item.address1 === caContact.address1 ? null : { first_name: [ 'Bad name' ] }
		);

		await renderWithFakeTimers(
			<ContactForm
				initialData={ caContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		await screen.findByRole( 'button', { name: 'Save' } );
		await waitFor( () => expect( validate ).toHaveBeenCalled(), { timeout: 3000 } );
		await user.type( await screen.findByRole( 'textbox', { name: 'Address' } ), 'x' );

		expect( await screen.findByText( 'Bad name', {}, { timeout: 3000 } ) ).toBeVisible();
	} );

	test( 'shows a server error for the State field after the State changes', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = validateWith( ( item ) =>
			item.state === 'BC' ? { state: [ 'Bad state' ] } : null
		);

		await renderWithFakeTimers(
			<ContactForm
				initialData={ caContact }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		await user.click( await screen.findByRole( 'combobox', { name: /^Select Province/ } ) );
		await user.click( await screen.findByRole( 'option', { name: 'British Columbia' } ) );
		await user.tab();

		expect( await screen.findByText( 'Bad state', {}, { timeout: 3000 } ) ).toBeVisible();
	} );

	test( 'requires a State when the country has a states list', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = validateWith( () => null );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ { ...caContact, state: '' } }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const province = await screen.findByRole( 'combobox', { name: /^Select Province/ } );
		// A field outside the State row, so the State row's own values do not change.
		await user.type( screen.getByRole( 'textbox', { name: 'Address' } ), 'x' );
		await waitFor( () => expect( validate ).toHaveBeenCalled(), { timeout: 3000 } );

		expect( await screen.findByText( 'This field is required.' ) ).toBeVisible();
		expect( save ).toBeDisabled();

		// Picking a province is the only change that unblocks Save.
		await user.click( province );
		await user.click( await screen.findByRole( 'option', { name: 'Alberta' } ) );
		await waitFor( () => expect( save ).toBeEnabled(), { timeout: 3000 } );
	} );

	test( 'lifts the State requirement once the country has no states list', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ { ...caContact, state: '' } }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		await screen.findByRole( 'combobox', { name: /^Select Province/ } );
		await user.type( screen.getByRole( 'textbox', { name: 'City' } ), 'x' );
		expect( await screen.findByText( 'This field is required.' ) ).toBeVisible();
		expect( save ).toBeDisabled();

		await user.selectOptions( screen.getByRole( 'combobox', { name: 'Country' } ), 'NZ' );

		await waitFor(
			() => {
				expect( screen.queryByText( 'This field is required.' ) ).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );

	test( 'shows a server error for a free-text State', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = validateWith( ( item ) => ( item.state ? { state: [ 'Bad state' ] } : null ) );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					phone: '+64.211234567',
					countryCode: 'NZ',
					city: 'Wellington',
					state: '',
					postalCode: '6011',
					extra: {},
				} }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		await user.type( await screen.findByRole( 'textbox', { name: /^State/ } ), 'Nowhere' );
		await user.tab();

		expect( await screen.findByText( 'Bad state', {}, { timeout: 3000 } ) ).toBeVisible();
	} );

	test( 'shows no state as selected for a short states list and an empty state', async () => {
		await renderLoaded(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					phone: '+61.212345678',
					countryCode: 'AU',
					city: 'Sydney',
					state: '',
					postalCode: '2000',
					extra: {},
				} }
				domainNames={ [ 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const stateControl = await screen.findByRole( 'combobox', { name: /^Select State/ } );
		expect( stateControl.tagName ).toBe( 'INPUT' );
		expect( stateControl ).toHaveValue( '' );
	} );
	test( 'recovers from a rejected .fr organization name that was cleared before the endpoint answered', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.organization === 'A.'
					? { success: false, messages: { organization: [ 'Invalid organization.' ] } }
					: { success: true }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.selectOptions( registrantType, 'organization' );
		const organization = await screen.findByRole( 'textbox', { name: 'Organization' } );
		await user.type( organization, 'A.' );
		await user.clear( organization );
		await user.selectOptions( registrantType, 'individual' );
		// Let the debounced request for the cleared name go out and its rejection
		// reach the form before the next edit.
		await waitFor( () => expect( validate ).toHaveBeenCalled() );
		await act( async () => {
			await vi.mocked( validate ).mock.results[ 0 ].value;
		} );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );

		await waitFor(
			() => {
				expect( screen.queryByText( 'Invalid organization.' ) ).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );
	test( 'keeps focus in the field being edited when a .fr organization name is missing', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					extra: { fr: { registrantType: 'organization' } },
				} }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ alwaysValid }
			/>
		);

		const firstName = await screen.findByRole( 'textbox', { name: 'First name' } );
		await user.type( firstName, 'a' );
		expect(
			await screen.findByText( /Enter the name of the company or organization/ )
		).toBeVisible();
		await user.keyboard( 'bcdef' );

		expect( firstName ).toHaveValue( 'Marieabcdef' );
		expect( screen.getByRole( 'textbox', { name: 'Organization' } ) ).toHaveValue( '' );
	} );
	test( 'drops the endpoint’s missing .fr organization error once the registrant becomes an individual', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.extra?.fr?.registrantType === 'organization' && ! item.organization
					? { success: false, messages: { organization: [ 'Organization is not valid.' ] } }
					: { success: true }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.selectOptions( registrantType, 'organization' );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );
		await waitFor( () => expect( validate ).toHaveBeenCalled() );
		await user.selectOptions( registrantType, 'individual' );

		await waitFor(
			() => {
				expect( screen.queryByText( 'Organization is not valid.' ) ).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );
	test( 'keeps the endpoint’s rejection of a .fr organization name once the registrant type changes', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.organization === 'A.'
					? { success: false, messages: { organization: [ 'Invalid organization.' ] } }
					: { success: true }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ { ...frIndividualContact, extra: {} } }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.type( await screen.findByRole( 'textbox', { name: /Organization/ } ), 'A.' );
		expect( await screen.findByText( 'Invalid organization.', {} ) ).toBeVisible();
		await user.selectOptions( registrantType, 'organization' );

		expect( screen.getByText( 'Invalid organization.' ) ).toBeVisible();
		expect( save ).toBeDisabled();
	} );
	test( 'keeps the endpoint’s missing organization error for a domain that is not .fr', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.organization
					? { success: true }
					: { success: false, messages: { organization: [ 'Organization is required.' ] } }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ { ...frIndividualContact, extra: { ca: { lang: 'EN', legalType: 'CCO' } } } }
				domainNames={ [ 'example.ca' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );

		expect( await screen.findByText( 'Organization is required.', {} ) ).toBeVisible();
		expect( save ).toBeDisabled();
	} );
	test( 'keeps focus in the .fr organization field when clearing it while another field has an endpoint error', async () => {
		// Typing has to take time, or the frame that can move focus never runs between keystrokes.
		const user = userEvent.setup( { delay: 20, advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( () =>
			Promise.resolve( { success: false, messages: { first_name: [ 'Invalid first name.' ] } } )
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					organization: 'Acme',
					extra: { fr: { registrantType: 'organization' } },
				} }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const firstName = await screen.findByRole( 'textbox', { name: 'First name' } );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );
		// The endpoint's new error takes focus to the field it is about.
		await waitFor( () => expect( firstName ).toHaveFocus() );

		const organization = screen.getByRole( 'textbox', { name: 'Organization' } );
		await user.clear( organization );
		expect(
			await screen.findByText( /Enter the name of the company or organization/ )
		).toBeVisible();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 100 );
		} );
		await user.keyboard( 'Beta' );

		expect( organization ).toHaveValue( 'Beta' );
		expect( firstName ).toHaveValue( 'Marie' );
	} );
	test( 'keeps the endpoint’s missing organization error when a .fr domain is edited with another TLD', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.organization
					? { success: true }
					: { success: false, messages: { organization: [ 'Organization is required.' ] } }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					extra: {
						fr: { registrantType: 'organization' },
						ca: { lang: 'EN', legalType: 'CCO' },
					},
				} }
				domainNames={ [ 'example.fr', 'example.ca' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );
		await waitFor( () => expect( validate ).toHaveBeenCalled() );
		await act( async () => {
			await vi.mocked( validate ).mock.results[ 0 ].value;
		} );
		await user.selectOptions( registrantType, 'individual' );

		expect( await screen.findByText( 'Organization is required.' ) ).toBeVisible();
		expect( save ).toBeDisabled();
	} );
	test( 'drops the endpoint’s missing .fr organization error once the registrant becomes an individual alongside another TLD', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.extra?.fr?.registrantType === 'organization' && ! item.organization
					? { success: false, messages: { organization: [ 'Organization is not valid.' ] } }
					: { success: true }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ frIndividualContact }
				domainNames={ [ 'example.fr', 'example.com' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const save = await screen.findByRole( 'button', { name: 'Save' } );
		const registrantType = screen.getByRole( 'combobox', { name: "Who's this domain for?" } );

		await user.selectOptions( registrantType, 'organization' );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );
		await waitFor( () => expect( validate ).toHaveBeenCalled() );
		await act( async () => {
			await vi.mocked( validate ).mock.results[ 0 ].value;
		} );
		await user.selectOptions( registrantType, 'individual' );

		await waitFor(
			() => {
				expect( screen.queryByText( 'Organization is not valid.' ) ).not.toBeInTheDocument();
				expect( save ).toBeEnabled();
			},
			{ timeout: 3000 }
		);
	} );
	test( 'keeps focus in the .fr organization field when the endpoint rejects the name again', async () => {
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );
		const validate = vi.fn( ( item: DomainContactDetails ) =>
			Promise.resolve(
				item.organization?.startsWith( 'A.' )
					? {
							success: false,
							messages: {
								first_name: [ 'Invalid first name.' ],
								organization: [ 'Invalid organization.' ],
							},
						}
					: { success: true }
			)
		) as unknown as ContactFormProps[ 'validate' ];

		await renderWithFakeTimers(
			<ContactForm
				initialData={ {
					...frIndividualContact,
					organization: 'A.',
					extra: { fr: { registrantType: 'organization' } },
				} }
				domainNames={ [ 'example.fr' ] }
				agreements={ automatticAgreement }
				isSubmitting={ false }
				onSubmit={ vi.fn() }
				validate={ validate }
			/>
		);

		const firstName = await screen.findByRole( 'textbox', { name: 'First name' } );
		await user.type( screen.getByRole( 'textbox', { name: 'Last name' } ), 'x' );
		await waitFor( () => expect( firstName ).toHaveFocus() );

		const organization = screen.getByRole( 'textbox', { name: 'Organization' } );
		await user.type( organization, 'b' );
		await waitFor( () => expect( validate ).toHaveBeenCalledTimes( 2 ), { timeout: 3000 } );
		expect( await screen.findByText( 'Invalid organization.' ) ).toBeVisible();
		await act( async () => {
			await vi.advanceTimersByTimeAsync( 100 );
		} );
		await user.keyboard( 'c' );

		expect( organization ).toHaveValue( 'A.bc' );
		expect( firstName ).toHaveValue( 'Marie' );
	} );
} );
