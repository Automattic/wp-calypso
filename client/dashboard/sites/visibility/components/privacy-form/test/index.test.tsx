/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import { PrivacyForm } from '../index';
import type { Site, SiteSettings } from '@automattic/api-core';

const site = { ID: 123, slug: 'example.wordpress.com' } as Site;

const comingSoonSettings = {
	blog_public: 0,
	wpcom_coming_soon: 0,
	wpcom_public_coming_soon: 1,
	wpcom_data_sharing_opt_out: false,
} as SiteSettings;

const publicSettings = {
	blog_public: 1,
	wpcom_coming_soon: 0,
	wpcom_public_coming_soon: 0,
	wpcom_data_sharing_opt_out: false,
} as SiteSettings;

function mockApi() {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains: [] } );
	return nock( 'https://public-api.wordpress.com' )
		.post( `/rest/v1.4/sites/${ site.ID }/settings` )
		.reply( 200, { updated: {} } );
}

describe( '<PrivacyForm>', () => {
	test( 'names the old and the new visibility in the snackbar after changing it', async () => {
		const user = userEvent.setup();
		const saveRequest = mockApi();
		render(
			<>
				<PrivacyForm site={ site } settings={ comingSoonSettings } />
				<Snackbars />
			</>
		);

		await user.click( screen.getByRole( 'radio', { name: 'Public' } ) );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		await waitFor( () => expect( saveRequest.isDone() ).toBe( true ) );
		// The notice text also lands in the a11y live region, so this matches twice.
		const [ notice ] = await screen.findAllByText(
			'Site visibility changed from Coming soon to Public.'
		);
		expect( notice ).toBeVisible();
	} );

	test( 'keeps the generic snackbar when only the search engine settings change', async () => {
		const user = userEvent.setup();
		const saveRequest = mockApi();
		render(
			<>
				<PrivacyForm site={ site } settings={ publicSettings } />
				<Snackbars />
			</>
		);

		await user.click(
			screen.getByRole( 'checkbox', { name: 'Discourage search engines from indexing this site' } )
		);
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		await waitFor( () => expect( saveRequest.isDone() ).toBe( true ) );
		const [ notice ] = await screen.findAllByText( 'Site visibility settings saved.' );
		expect( notice ).toBeVisible();
	} );
} );
