/**
 * @vitest-environment jsdom
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { StaticSiteImportFailed } from '..';
import { render } from '../../../../../test-utils';
import type { StaticSiteImportSearch } from '../../../types';
import type { Site } from '@automattic/api-core';

const site = {
	ID: 42,
	slug: 'busybears.wordpress.com',
	URL: 'https://busybears.wordpress.com',
	options: { admin_url: 'https://busybears.wordpress.com/wp-admin/' },
} as unknown as Site;

const search = {
	importSessionId: 'abc123',
	from: 'busybearscleaning.com',
	platform: 'wix',
};

function setSearch( values: StaticSiteImportSearch ) {
	const query = new URLSearchParams();
	for ( const [ key, value ] of Object.entries( values ) ) {
		if ( value !== undefined ) {
			query.set( key, value );
		}
	}
	window.history.replaceState( {}, '', `/?${ query }` );
}

beforeEach( () => setSearch( search ) );

describe( 'StaticSiteImportFailed', () => {
	beforeEach( () => nock.cleanAll() );
	afterEach( () => nock.cleanAll() );

	test( 'says nothing is lost and names the old site', async () => {
		const purchases = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [] );
		render( <StaticSiteImportFailed site={ site } /> );
		await waitFor( () => expect( purchases.isDone() ).toBe( true ) );

		expect( screen.getByText( 'Your move stopped' ) ).toBeVisible();
		expect(
			screen.getByText( 'Nothing is lost, and busybearscleaning.com is still online.' )
		).toBeVisible();
	} );

	test( 'sends Get a refund to cancelling the site’s plan', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [
				{ ID: 777, is_plan: false, product_slug: 'domain_map' },
				{ ID: 991, is_plan: true, product_slug: 'personal-bundle-monthly' },
			] );
		// Its own site, so an earlier test's cached purchases don't answer for it.
		const paidSite = { ...site, ID: 77, slug: 'paid.wordpress.com' } as unknown as Site;
		render( <StaticSiteImportFailed site={ paidSite } /> );

		await waitFor( () =>
			expect( screen.getByRole( 'link', { name: 'Get a refund' } ) ).toHaveAttribute(
				'href',
				expect.stringContaining( '/me/purchases/paid.wordpress.com/991/cancel' )
			)
		);
	} );

	test.each( [
		[
			'tells the customer our team will reach out when wpcom refused the handoff',
			'migration_request_not_submitted',
			'We couldn’t submit your migration request automatically. Our team has been notified and will reach out by email.',
			false,
		],
		[
			'tells the customer they reached today’s limit',
			'too_many_requests',
			'You’ve already sent us several migration requests today. Our team will follow up by email on the ones we’ve received. If you need to add details, just reply to that email.',
			false,
		],
		[
			'asks the customer to try again when our team couldn’t be reached',
			'internal_error',
			'We couldn’t reach our team. Please try again.',
			true,
		],
	] )( '%s', async ( _, code, message, canRetry ) => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [] );
		nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/help/migration-ticket/new' )
			.reply( 422, { code, message: 'Server message', data: { status: 422 } } );
		render( <StaticSiteImportFailed site={ site } /> );

		await userEvent.click( screen.getByRole( 'button', { name: 'Let our team move it' } ) );

		expect( await screen.findByText( message ) ).toBeVisible();
		// A refused handoff would only be refused again, so it isn't offered.
		expect( screen.queryAllByRole( 'button', { name: 'Let our team move it' } ) ).toHaveLength(
			canRetry ? 1 : 0
		);
	} );

	test( 'offers no refund when the site has no plan to refund', async () => {
		const purchases = nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [] );
		render( <StaticSiteImportFailed site={ site } /> );
		await waitFor( () => expect( purchases.isDone() ).toBe( true ) );

		expect( screen.queryByRole( 'link', { name: 'Get a refund' } ) ).not.toBeInTheDocument();
		expect( screen.getByRole( 'button', { name: 'Let our team move it' } ) ).toBeVisible();
	} );

	test( 'hands the move to our migrations team as a non-WordPress migration ticket', async () => {
		nock( 'https://public-api.wordpress.com' )
			.get( '/rest/v1.2/upgrades' )
			.query( true )
			.reply( 200, [] );
		const ticket = nock( 'https://public-api.wordpress.com' )
			.post( '/wpcom/v2/help/migration-ticket/new', {
				blog_url: 'busybears.wordpress.com',
				from_url: 'busybearscleaning.com',
				locale: 'en',
				context: 'site_is_not_wordpress',
				import_session_id: 'abc123',
			} )
			.reply( 200, { success: true } );

		render( <StaticSiteImportFailed site={ site } /> );
		await userEvent.click( screen.getByRole( 'button', { name: 'Let our team move it' } ) );

		expect(
			await screen.findByText(
				'Our team has your move. We’ll email you to finish moving your site.'
			)
		).toBeVisible();
		expect( ticket.isDone() ).toBe( true );
		expect(
			screen.queryByRole( 'button', { name: 'Let our team move it' } )
		).not.toBeInTheDocument();
	} );
} );
