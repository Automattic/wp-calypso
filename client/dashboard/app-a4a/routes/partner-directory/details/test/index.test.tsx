/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import PartnerDirectoryDetailsScreen from '..';
import PartnerDirectoryDetailsContent from '../../../../../agency/partner-directory/details/details-content';
import { PARTNER_DIRECTORY_ROUTE } from '../../../../../agency/partner-directory/paths';
import { NavigationBlockerRegistry } from '../../../../../app/navigation-blocker';
import { navigationStore } from '../../../../../app/navigation-blocker/navigation-blocker-store';
import { render } from '../../../../../test-utils';
import type { AgencyProfile } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

function makeProfile(): AgencyProfile {
	return {
		company_details: {
			name: 'Test Agency',
			email: 'test@example.com',
			website: 'https://example.com',
			bio_description: 'We build sites.',
			logo_url: 'https://example.com/logo.png',
			landing_page_url: '',
			country: 'US',
		},
		listing_details: {
			is_available: true,
			is_global: false,
			industries: [ 'technology_and_it_services' ],
			services: [ 'seo' ],
			products: [ 'wordpress_com' ],
			languages_spoken: [ 'en' ],
		},
		budget_details: {
			budget_lower_range: '0',
			budget_upper_range: '',
			has_hourly_rate: false,
			hourly_rate_value: '',
		},
		partner_directory_application: null,
	};
}

function mockAgency( profile: AgencyProfile | null = null ) {
	nock( API )
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: 123, name: 'Test Agency', profile } ] )
		.persist();
}

function mockCountryRegions() {
	nock( API )
		.get( '/wpcom/v2/woocommerce/countries/regions/' )
		.query( true )
		.reply( 200, { US: 'United States (US)', 'US:TX': 'United States (US) — Texas' } )
		.persist();
}

function mockPreferences( preferences: Record< string, unknown > = {} ) {
	nock( API )
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: preferences } )
		.persist();
}

// The save is a PUT, and `agencyProfileMutation` throws unless the response
// carries the saved profile back.
function mockSave() {
	nock( API )
		.put( '/wpcom/v2/agency/123/profile' )
		.reply( 200, { id: 123, name: 'Test Agency', profile: makeProfile() } );
}

beforeAll( () => {
	// jsdom doesn't implement scrollIntoView, which the form calls when
	// validation fails on the fields above the fold.
	window.HTMLElement.prototype.scrollIntoView = vi.fn();
} );

beforeEach( () => {
	nock.cleanAll();
} );

describe( '<PartnerDirectoryDetailsScreen>', () => {
	test( 'shows validation errors when saving an empty profile', async () => {
		mockAgency();
		mockCountryRegions();
		mockPreferences();

		render( <PartnerDirectoryDetailsScreen /> );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Save public profile' } ) );

		expect( screen.getByText( 'Company name can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Email can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Website can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Bio description can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Company location can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Please provide industries' ) ).toBeVisible();
	} );

	test( 'prefills the form from the saved profile', async () => {
		mockAgency( makeProfile() );
		mockCountryRegions();
		mockPreferences();

		render( <PartnerDirectoryDetailsScreen /> );

		expect( await screen.findByRole( 'textbox', { name: 'Company name' } ) ).toHaveValue(
			'Test Agency'
		);
		expect( screen.getByRole( 'textbox', { name: 'Company email' } ) ).toHaveValue(
			'test@example.com'
		);
	} );

	test( 'asks before leaving with unsaved changes', async () => {
		mockAgency( makeProfile() );
		mockCountryRegions();
		mockPreferences();

		render( <PartnerDirectoryDetailsScreen /> );

		const bio = await screen.findByRole( 'textbox', { name: 'Company bio' } );
		expect( screen.getByRole( 'link', { name: 'Cancel' } ) ).toBeVisible();
		expect( navigationStore.getSnapshot().shouldBlock ).toBe( false );

		await userEvent.type( bio, ' And apps.' );

		expect( navigationStore.getSnapshot().shouldBlock ).toBe( true );
	} );

	test( 'saves the profile and reports the saved agency back', async () => {
		mockCountryRegions();
		const updatedAgency = { id: 123, name: 'Test Agency', profile: makeProfile() };
		const scope = nock( API ).put( '/wpcom/v2/agency/123/profile' ).reply( 200, updatedAgency );

		const onSubmitSuccess = vi.fn();

		render(
			<PartnerDirectoryDetailsContent
				agency={ { id: 123, profile: makeProfile() } }
				recordTracksEvent={ vi.fn() }
				onSubmitSuccess={ onSubmitSuccess }
			/>
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Save public profile' } ) );

		await waitFor( () => expect( onSubmitSuccess ).toHaveBeenCalled() );
		expect( scope.isDone() ).toBe( true );
	} );

	test( 'returns straight to the Partner Directory for a partner who already answered', async () => {
		mockAgency( makeProfile() );
		mockCountryRegions();
		mockPreferences( {
			'a4a-feedback': {
				'partner-directory-details-added': { lastSkippedAt: 1757000000000 },
			},
		} );
		mockSave();
		const confirm = vi.spyOn( window, 'confirm' );

		const { router } = render(
			<>
				<PartnerDirectoryDetailsScreen />
				<NavigationBlockerRegistry />
			</>
		);

		await userEvent.type(
			await screen.findByRole( 'textbox', { name: 'Company bio' } ),
			' And apps.'
		);
		await userEvent.click( screen.getByRole( 'button', { name: 'Save public profile' } ) );

		await waitFor( () =>
			expect( screen.queryByText( 'Details successfully added!' ) ).not.toBeInTheDocument()
		);
		await waitFor( () => expect( router.state.location.pathname ).toBe( PARTNER_DIRECTORY_ROUTE ) );
		expect( confirm ).not.toHaveBeenCalled();
		expect( navigationStore.getSnapshot().shouldBlock ).toBe( false );
	} );
} );
