/**
 * @vitest-environment jsdom
 */

import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import { vi } from 'vitest';
import SiteChangeAddressContent from '..';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import type { DomainSummary, Site } from '@automattic/api-core';

let mockHasEnTranslation = true;

vi.mock( '@automattic/i18n-utils', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/i18n-utils' ) >(
		'@automattic/i18n-utils'
	) ),
	useHasEnTranslation: () => () => mockHasEnTranslation,
} ) );

const SITE_ID = 1;

const site = {
	ID: SITE_ID,
	slug: 'test-site.wordpress.com',
} as Site;

const domain = {
	domain: 'test-site.wordpress.com',
	blog_id: SITE_ID,
	subtype: { id: 'default_address', label: 'Default Address' },
	tags: [],
} as unknown as DomainSummary;

function mockValidate( status: number, body: Record< string, unknown > = {} ) {
	return nock( 'https://public-api.wordpress.com' )
		.post( `/wpcom/v2/sites/${ SITE_ID }/site-address-change/validate` )
		.reply( status, body );
}

function renderContent() {
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains: [ domain ] } );

	return render(
		<>
			<SiteChangeAddressContent site={ site } domain={ domain } onClose={ vi.fn() } />
			<Snackbars />
		</>
	);
}

async function submitAddress( value: string ) {
	const user = userEvent.setup();
	await user.type( screen.getByRole( 'textbox', { name: 'New site address' } ), value );
	await user.click( screen.getByRole( 'button', { name: 'Next' } ) );
	return user;
}

describe( '<SiteChangeAddressContent>', () => {
	beforeEach( () => {
		mockHasEnTranslation = true;
	} );

	test( 'suggests adding a custom domain when the site has none', async () => {
		renderContent();

		expect(
			await screen.findByText(
				'A custom domain is easier to share and remember than a wordpress.com address. You will also keep this one.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Add a custom domain' } ) ).toBeVisible();
	} );

	test( 'shows the current address as the placeholder of the new address', async () => {
		renderContent();

		expect( await screen.findByRole( 'textbox', { name: 'New site address' } ) ).toHaveAttribute(
			'placeholder',
			'test-site'
		);
	} );

	test( 'falls back to the previous custom domain suggestion until it is translated', async () => {
		mockHasEnTranslation = false;
		renderContent();

		expect( await screen.findByText( /Before changing site address, consider/ ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'adding a custom domain' } ) ).toBeVisible();
	} );

	beforeEach( () => {
		select( noticesStore )
			.getNotices()
			.forEach( ( notice ) => dispatch( noticesStore ).removeNotice( notice.id ) );
	} );

	test( 'shows a server validation error on the field', async () => {
		mockValidate( 403, {
			code: 'invalid',
			message: 'Sorry, that site address is unavailable.',
		} );
		renderContent();

		await submitAddress( 'taken' );

		expect( await screen.findByText( 'Sorry, that site address is unavailable.' ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Next' } ) ).toBeDisabled();
		expect( select( noticesStore ).getNotices() ).toEqual( [] );
	} );

	test( 'shows the field error when the form is submitted with Enter', async () => {
		mockValidate( 403, {
			code: 'invalid',
			message: 'Sorry, that site address is unavailable.',
		} );
		renderContent();

		const user = userEvent.setup();
		await user.type( screen.getByRole( 'textbox', { name: 'New site address' } ), 'taken{Enter}' );

		expect( await screen.findByText( 'Sorry, that site address is unavailable.' ) ).toBeVisible();
	} );

	test( 'shows HTML validation messages as plain text', async () => {
		mockValidate( 403, {
			code: 'invalid',
			message: 'Please <a href="https://example.com/help">choose another</a> address.',
		} );
		renderContent();

		await submitAddress( 'taken' );

		expect( await screen.findByText( 'Please choose another address.' ) ).toBeVisible();
	} );

	test( 'clears the field error once the address is edited', async () => {
		mockValidate( 403, {
			code: 'invalid',
			message: 'Sorry, that site address is unavailable.',
		} );
		renderContent();

		const user = await submitAddress( 'taken' );
		await screen.findByText( 'Sorry, that site address is unavailable.' );

		await user.type( screen.getByRole( 'textbox', { name: 'New site address' } ), '2' );

		expect(
			screen.queryByText( 'Sorry, that site address is unavailable.' )
		).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Next' } ) ).toBeEnabled();
	} );

	test( 'shows a snackbar instead of a field error when validation fails for another reason', async () => {
		mockValidate( 500, { code: 'unexpected', message: 'An unexpected error occurred.' } );
		renderContent();

		await submitAddress( 'newaddress' );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'An unexpected error occurred.' );
		expect( snackbar ).toHaveClass( 'is-error' );
		expect( screen.getByRole( 'button', { name: 'Next' } ) ).toBeEnabled();
	} );

	test( 'shows a link in the server’s message as a snackbar action', async () => {
		mockValidate( 500, {
			code: 'unexpected',
			message: 'Please <a href="https://example.com/help">contact support</a> to continue.',
		} );
		renderContent();

		await submitAddress( 'newaddress' );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'Please contact support to continue.' );
		expect( within( snackbar ).getByRole( 'link', { name: 'contact support' } ) ).toHaveAttribute(
			'href',
			'https://example.com/help'
		);
	} );

	test( 'shows a snackbar when the address change fails', async () => {
		mockValidate( 200, { success: true } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/sites/${ SITE_ID }/site-address-change/nonce` )
			.reply( 200, '"nonce"' );
		nock( 'https://public-api.wordpress.com' )
			.post( `/wpcom/v2/sites/${ SITE_ID }/site-address-change` )
			.reply( 500, { error: 'unexpected', message: 'The address could not be changed.' } );
		renderContent();

		const user = await submitAddress( 'newaddress' );
		await user.click( await screen.findByRole( 'checkbox' ) );
		await user.click( screen.getByRole( 'button', { name: 'Confirm' } ) );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent( 'The address could not be changed.' );
	} );

	test( 'moves to the confirm step once the address is valid', async () => {
		mockValidate( 200, { success: true } );
		renderContent();

		await submitAddress( 'newaddress' );

		expect( await screen.findByRole( 'button', { name: 'Confirm' } ) ).toBeVisible();
	} );
} );
