/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../../test-utils';
import PartnerDirectoryDetailsContent from '../index';
import type { AgencyProfile } from '@automattic/api-core';

vi.mock( '../../../../../app/navigation-blocker', () => ( { NavigationBlocker: () => null } ) );

const AGENCY_ID = 1;
const DRAFT_KEY = `a4a-partner-directory-details-draft-${ AGENCY_ID }`;

const profile = {
	company_details: {
		name: 'Saved agency',
		email: 'hello@example.com',
		website: 'https://example.com',
		bio_description: 'We build sites.',
		logo_url: '',
		landing_page_url: '',
		country: 'DE',
	},
	listing_details: {
		is_available: true,
		is_global: false,
		industries: [ 'Retail' ],
		services: [ 'Web design' ],
		products: [ 'WordPress' ],
		languages_spoken: [ 'English' ],
	},
	budget_details: { budget_lower_range: '0' },
} as AgencyProfile;

function renderForm(
	props: Partial< Parameters< typeof PartnerDirectoryDetailsContent >[ 0 ] > = {}
) {
	nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/woocommerce/countries/regions/' )
		.reply( 200, { DE: 'Germany (DE)' } );
	return render(
		<PartnerDirectoryDetailsContent
			agency={ { id: AGENCY_ID, profile } }
			recordTracksEvent={ vi.fn() }
			{ ...props }
		/>
	);
}

describe( '<PartnerDirectoryDetailsContent>', () => {
	beforeEach( () => window.localStorage.clear() );

	test( 'opens the logo guidelines without submitting the form around it', async () => {
		const user = userEvent.setup();
		const onSubmit = vi.fn( ( event: SubmitEvent ) => event.preventDefault() );
		const openSupportGuide = vi.fn();
		nock( 'https://public-api.wordpress.com' )
			.get( '/wpcom/v2/woocommerce/countries/regions/' )
			.reply( 200, {} );
		render(
			<form onSubmit={ ( event ) => onSubmit( event.nativeEvent as SubmitEvent ) }>
				<PartnerDirectoryDetailsContent
					agency={ { id: AGENCY_ID, profile } }
					recordTracksEvent={ vi.fn() }
					openSupportGuide={ openSupportGuide }
				/>
			</form>
		);

		await user.click( screen.getByRole( 'button', { name: 'View our logo guidelines.' } ) );

		expect( openSupportGuide ).toHaveBeenCalledWith(
			expect.stringContaining( 'add-a-logo-to-your-partner-directory-profile' )
		);
		expect( onSubmit ).not.toHaveBeenCalled();
	} );

	test( 'restores unsaved changes from an earlier visit over the saved profile', () => {
		window.localStorage.setItem(
			DRAFT_KEY,
			JSON.stringify( { savedAt: Date.now(), fields: { name: 'Draft agency' } } )
		);
		renderForm();

		expect( screen.getByRole( 'textbox', { name: 'Company name' } ) ).toHaveValue( 'Draft agency' );
		expect( screen.getByRole( 'textbox', { name: 'Company email' } ) ).toHaveValue(
			'hello@example.com'
		);
	} );

	test( 'shows the saved profile when the stored draft can’t be read', () => {
		window.localStorage.setItem( DRAFT_KEY, '{ not json' );
		renderForm();

		expect( screen.getByRole( 'textbox', { name: 'Company name' } ) ).toHaveValue( 'Saved agency' );
	} );

	test( 'shows the saved profile when the stored draft is older than a week', () => {
		window.localStorage.setItem(
			DRAFT_KEY,
			JSON.stringify( {
				savedAt: Date.now() - 8 * 24 * 60 * 60 * 1000,
				fields: { name: 'Old draft' },
			} )
		);
		renderForm();

		expect( screen.getByRole( 'textbox', { name: 'Company name' } ) ).toHaveValue( 'Saved agency' );
		expect( window.localStorage.getItem( DRAFT_KEY ) ).toBeNull();
	} );

	test( 'keeps edits until the profile saves, then forgets them', async () => {
		const user = userEvent.setup();
		const onSubmitSuccess = vi.fn();
		nock( 'https://public-api.wordpress.com' )
			.put( `/wpcom/v2/agency/${ AGENCY_ID }/profile` )
			.reply( 200, { id: AGENCY_ID, profile } );
		renderForm( { onSubmitSuccess } );

		const name = screen.getByRole( 'textbox', { name: 'Company name' } );
		await user.clear( name );
		await user.type( name, 'New agency' );
		expect( JSON.parse( window.localStorage.getItem( DRAFT_KEY ) ?? '{}' ).fields ).toEqual( {
			name: 'New agency',
		} );

		await user.click( screen.getByRole( 'button', { name: 'Save public profile' } ) );

		await waitFor( () => expect( onSubmitSuccess ).toHaveBeenCalled() );
		expect( window.localStorage.getItem( DRAFT_KEY ) ).toBeNull();
	} );
} );
