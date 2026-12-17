/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import PartnerDirectoryExpertiseScreen from '..';
import PartnerDirectoryExpertiseContent from '../../../../../agency/partner-directory/expertise/expertise-content';
import { navigationStore } from '../../../../../app/navigation-blocker/navigation-blocker-store';
import { render } from '../../../../../test-utils';
import type { AgencyPartnerDirectoryApplication, AgencyProfile } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

function makeProfile(
	application: AgencyPartnerDirectoryApplication | null = null
): AgencyProfile {
	return {
		company_details: {
			name: 'Test Agency',
			email: 'test@example.com',
			website: 'https://example.com',
			bio_description: 'We build sites.',
			logo_url: '',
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
		partner_directory_application: application,
	};
}

function makeApplication(): AgencyPartnerDirectoryApplication {
	return {
		status: 'in-progress',
		directories: [
			{
				status: 'approved',
				directory: 'wordpress',
				urls: [
					'https://one.example.com',
					'https://two.example.com',
					'https://three.example.com',
					'https://four.example.com',
					'https://five.example.com',
				],
				note: '',
				is_published: true,
			},
		],
		feedback_url: 'https://example.com/reviews',
		is_published: true,
	};
}

function mockAgency( application: AgencyPartnerDirectoryApplication | null = null ) {
	nock( API )
		.get( '/wpcom/v2/agency' )
		.query( true )
		.reply( 200, [ { id: 123, name: 'Test Agency', profile: makeProfile( application ) } ] )
		.persist();
}

beforeAll( () => {
	// jsdom doesn't implement scrollIntoView, which the form calls when
	// validation fails on the fields above the fold.
	window.HTMLElement.prototype.scrollIntoView = vi.fn();
} );

beforeEach( () => {
	nock.cleanAll();
} );

describe( '<PartnerDirectoryExpertiseScreen>', () => {
	test( 'invites a new agency to submit an application', async () => {
		mockAgency();

		render( <PartnerDirectoryExpertiseScreen /> );

		expect( await screen.findByRole( 'button', { name: 'Submit my application' } ) ).toBeVisible();
		expect( screen.getByRole( 'checkbox', { name: 'WordPress.com' } ) ).not.toBeChecked();
		expect( screen.getByRole( 'link', { name: 'Cancel' } ) ).toBeVisible();
	} );

	test( 'asks before leaving with unsaved changes', async () => {
		mockAgency( makeApplication() );

		render( <PartnerDirectoryExpertiseScreen /> );

		const feedbackUrl = await screen.findByRole( 'textbox', { name: 'Share customer feedback' } );
		expect( navigationStore.getSnapshot().shouldBlock ).toBe( false );

		await userEvent.type( feedbackUrl, '/new' );

		expect( navigationStore.getSnapshot().shouldBlock ).toBe( true );
	} );

	test( 'shows validation errors when submitting an empty form', async () => {
		mockAgency();

		render( <PartnerDirectoryExpertiseScreen /> );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Submit my application' } ) );

		expect( screen.getByText( 'Services can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Products can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Directories can’t be empty' ) ).toBeVisible();
		expect( screen.getByText( 'Feedback URL can’t be empty' ) ).toBeVisible();
	} );

	test( 'requires client site URLs for newly selected directories', async () => {
		mockAgency( makeApplication() );

		render( <PartnerDirectoryExpertiseScreen /> );

		// Approved directories can't be unselected.
		expect( await screen.findByRole( 'checkbox', { name: 'WordPress.com' } ) ).toBeDisabled();

		await userEvent.click( screen.getByRole( 'checkbox', { name: 'Pressable.com' } ) );
		expect( screen.getByText( 'Relevant examples for Pressable.com' ) ).toBeVisible();

		await userEvent.click( screen.getByRole( 'button', { name: 'Update my expertise' } ) );
		expect( screen.getByText( 'Please provide valid URLs' ) ).toBeVisible();
	} );

	test( 'submits the application and reports the saved agency back', async () => {
		const application = makeApplication();
		const updatedAgency = { id: 123, name: 'Test Agency', profile: makeProfile( application ) };
		const scope = nock( API )
			.put( '/wpcom/v2/agency/123/profile/application' )
			.reply( 200, updatedAgency );

		const onSubmitSuccess = vi.fn();

		render(
			<PartnerDirectoryExpertiseContent
				agency={ { id: 123, profile: makeProfile( application ) } }
				recordTracksEvent={ vi.fn() }
				dashboardUrl="/partner-directory"
				onSubmitSuccess={ onSubmitSuccess }
			/>
		);

		await userEvent.type(
			screen.getByRole( 'textbox', { name: 'Share customer feedback' } ),
			'/new'
		);
		expect( navigationStore.getSnapshot().shouldBlock ).toBe( true );

		await userEvent.click( screen.getByRole( 'button', { name: 'Update my expertise' } ) );

		await waitFor( () => expect( onSubmitSuccess ).toHaveBeenCalled() );
		expect( scope.isDone() ).toBe( true );
		await waitFor( () => expect( navigationStore.getSnapshot().shouldBlock ).toBe( false ) );
	} );
} );
