/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { PrivacyForm } from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import type { Site, SiteSettings } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';

const site = { ID: 123, slug: 'test.wordpress.com' } as Site;

const comingSoonSettings = {
	blog_public: 0,
	wpcom_coming_soon: 0,
	wpcom_public_coming_soon: 1,
	wpcom_data_sharing_opt_out: false,
} as unknown as SiteSettings;

function mockRequests() {
	nock( API ).get( '/rest/v1.2/all-domains' ).query( true ).reply( 200, { domains: [] } );
	nock( API )
		.post( `/rest/v1.4/sites/${ site.ID }/settings` )
		.query( true )
		.reply( 200, { updated: {} } );
}

function renderForm( settings: SiteSettings ) {
	return render(
		<>
			<PrivacyForm site={ site } settings={ settings } />
			<Snackbars />
		</>
	);
}

describe( '<PrivacyForm>', () => {
	beforeEach( () => {
		nock.cleanAll();
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	test( 'names the old and new visibility when the visibility changes', async () => {
		mockRequests();
		const user = userEvent.setup();
		renderForm( comingSoonSettings );

		await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( await screen.findByTestId( 'snackbar' ) ).toHaveTextContent(
			'Site visibility changed from Coming soon to Public.'
		);
	} );

	test( 'keeps the generic message when only the search engine settings change', async () => {
		mockRequests();
		const user = userEvent.setup();
		renderForm( { ...comingSoonSettings, blog_public: 1, wpcom_public_coming_soon: 0 } );

		await user.click(
			screen.getByRole( 'checkbox', { name: 'Discourage search engines from indexing this site' } )
		);
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( await screen.findByTestId( 'snackbar' ) ).toHaveTextContent(
			'Site visibility settings saved.'
		);
	} );
} );
