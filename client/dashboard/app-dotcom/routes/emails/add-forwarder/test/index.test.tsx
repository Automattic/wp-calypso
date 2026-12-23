/**
 * @vitest-environment jsdom
 */
import { DomainSubtype, EmailProvider } from '@automattic/api-core';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import nock from 'nock';
import Snackbars from '../../../../../app/snackbars';
import { render } from '../../../../../test-utils';
import EmailsAddForwarderScreen from '../index';
import type { EmailAccount } from '@automattic/api-core';

const DOMAIN = 'example.com';

function mockApi( { accounts }: { accounts?: EmailAccount[] } = {} ) {
	// Eligible forwarding domain so the form renders.
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1/me/mailboxes' )
		.query( true )
		.reply(
			200,
			accounts ?? [
				{
					account_type: EmailProvider.Forwarding,
					can_user_add_email: true,
					domains: [ { domain: DOMAIN } ],
					emails: [],
				},
			]
		);

	// Existing forwarders for the eligible domain (queried on render).
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/domains/${ DOMAIN }/email` )
		.query( true )
		.reply( 200, { forwards: [], max_forwards: 100 } )
		.persist();
}

function mockDomainApi() {
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.2/domain-details/${ DOMAIN }/` )
		.reply( 200, {
			domain: DOMAIN,
			has_wpcom_nameservers: true,
			subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
		} );
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/domains/${ DOMAIN }/dns` )
		.reply( 200, { records: [] } );
}

describe( '<EmailsAddForwarderScreen>', () => {
	beforeEach( () => {
		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
	} );

	// DOTMSD-1342
	test( 'keeps Save disabled and shows a required-fields hint for an empty form', async () => {
		mockApi();
		render( <EmailsAddForwarderScreen /> );

		// The form renders once the eligible domain loads.
		expect( await screen.findByLabelText( 'Forward to' ) ).toBeVisible();

		expect( screen.getByText( /add at least one forwarding address to continue/i ) ).toBeVisible();
		expect( screen.getByRole( 'button', { name: 'Save' } ) ).toBeDisabled();
	} );

	// DOTMSD-1342
	test( 'rejects an invalid email in the Forward to field', async () => {
		mockApi();
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		const forwardTo = await screen.findByLabelText( 'Forward to' );
		await user.type( forwardTo, 'notanemail{Enter}' );

		// A malformed value is not tokenized, so the verification notice never appears.
		expect( screen.queryByText( /verified notanemail/i ) ).not.toBeInTheDocument();
		// Instead, an inline error explains the input is invalid.
		expect( screen.getByText( '“notanemail” isn’t a valid email address.' ) ).toBeVisible();
		// The Save button stays disabled because there is no valid forwarding address.
		expect( screen.getByRole( 'button', { name: 'Save' } ) ).toBeDisabled();
	} );

	test( 'shows the invalid address error only once the user leaves the field', async () => {
		mockApi();
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		const forwardTo = await screen.findByLabelText( 'Forward to' );
		await user.type( forwardTo, 'notanemail' );
		expect( screen.queryByText( /isn’t a valid email address/ ) ).not.toBeInTheDocument();

		await user.tab();
		expect( screen.getByText( '“notanemail” isn’t a valid email address.' ) ).toBeVisible();

		await user.type( forwardTo, 's' );
		expect( screen.queryByText( /isn’t a valid email address/ ) ).not.toBeInTheDocument();
	} );

	test( 'can save the other addresses after an invalid one is discarded', async () => {
		mockApi();
		mockDomainApi();
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		await user.type( await screen.findByLabelText( 'Email address' ), 'hello' );
		await user.click( screen.getByRole( 'combobox', { name: 'Domain' } ) );
		await user.click( await screen.findByRole( 'option', { name: DOMAIN } ) );
		await user.type( screen.getByLabelText( 'Forward to' ), 'me@example.org{Enter}notanemail' );
		const save = screen.getByRole( 'button', { name: 'Save' } );
		expect( save ).toBeDisabled();

		await user.tab();
		await waitFor( () => expect( save ).toBeEnabled() );
	} );

	// DOTMSD-1342
	test( 'accepts multiple valid forwarding addresses', async () => {
		mockApi();
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		const forwardTo = await screen.findByLabelText( 'Forward to' );
		await user.type( forwardTo, 'first@example.com{Enter}second@example.com{Enter}' );

		expect( screen.getByText( 'first@example.com' ) ).toBeVisible();
		expect( screen.getByText( 'second@example.com' ) ).toBeVisible();
		expect( screen.queryByText( /isn’t a valid email address/ ) ).not.toBeInTheDocument();
	} );

	// DOTMSD-1477
	test( 'offers a domain the user cannot buy paid email for', async () => {
		mockApi( {
			accounts: [
				{
					account_type: EmailProvider.Forwarding,
					can_user_add_email: false,
					domains: [ { domain: DOMAIN } ],
					emails: [] as EmailAccount[ 'emails' ],
				} as EmailAccount,
			],
		} );
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		await user.click( await screen.findByRole( 'combobox', { name: 'Domain' } ) );
		expect( await screen.findByRole( 'option', { name: DOMAIN } ) ).toBeVisible();
		expect(
			screen.queryByText( 'You do not have any domains eligible for email forwarding.' )
		).not.toBeInTheDocument();
	} );

	test( 'offers support when the forwarder can’t be added', async () => {
		mockApi();
		mockDomainApi();
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ DOMAIN }/email/new` )
			.reply( 400, { error: 'destination_failed', message: 'The destination was rejected.' } );
		const user = userEvent.setup();
		render(
			<>
				<EmailsAddForwarderScreen />
				<Snackbars />
			</>
		);

		await user.type( await screen.findByLabelText( 'Email address' ), 'hello' );
		await user.click( screen.getByRole( 'combobox', { name: 'Domain' } ) );
		await user.click( await screen.findByRole( 'option', { name: DOMAIN } ) );
		await user.type( screen.getByLabelText( 'Forward to' ), 'me@example.org{Enter}' );
		const save = screen.getByRole( 'button', { name: 'Save' } );
		await waitFor( () => expect( save ).toBeEnabled() );
		await user.click( save );

		const snackbar = await screen.findByRole( 'button', { name: 'Dismiss this notice' } );
		expect( snackbar ).toHaveTextContent(
			`Failed to add email forwarder for hello@${ DOMAIN } with message "The destination was rejected.". Please try again or contact support.`
		);
		expect( within( snackbar ).getByRole( 'link', { name: 'Support' } ) ).toHaveAttribute(
			'href',
			'https://wordpress.com/support/contact'
		);
	} );

	// DOTDEV-660
	test( 'does not save when Enter is pressed in an empty Forward to field', async () => {
		mockApi();
		mockDomainApi();
		const savedDestinations: string[][] = [];
		nock( 'https://public-api.wordpress.com' )
			.post( `/rest/v1.1/domains/${ DOMAIN }/email/new`, ( body ) => {
				savedDestinations.push( body.destinations );
				return true;
			} )
			.reply( 400, { error: 'destination_failed', message: 'The destination was rejected.' } )
			.persist();
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		await user.type( await screen.findByLabelText( 'Email address' ), 'hello' );
		await user.click( screen.getByRole( 'combobox', { name: 'Domain' } ) );
		await user.click( await screen.findByRole( 'option', { name: DOMAIN } ) );
		const forwardTo = screen.getByLabelText( 'Forward to' );
		await user.type( forwardTo, 'first@example.org{Enter}' );
		const save = screen.getByRole( 'button', { name: 'Save' } );
		await waitFor( () => expect( save ).toBeEnabled() );

		await user.type( forwardTo, '{Enter}second@example.org{Enter}' );
		await waitFor( () => expect( save ).toBeEnabled() );
		await user.click( save );

		await waitFor( () =>
			expect( savedDestinations ).toEqual( [ [ 'first@example.org', 'second@example.org' ] ] )
		);
	} );

	test( 'says which addresses still need to be verified', async () => {
		mockApi( {
			accounts: [
				{
					account_type: EmailProvider.Forwarding,
					domains: [ { domain: 'example.net' } ],
					emails: [
						{ target: 'verified@example.org', is_verified: true },
						{ target: 'unverified@example.org', is_verified: false },
					],
				} as EmailAccount,
			],
		} );
		const user = userEvent.setup();
		render( <EmailsAddForwarderScreen /> );

		await user.type(
			await screen.findByLabelText( 'Forward to' ),
			'Verified@example.org{Enter}unverified@example.org{Enter}new@example.org{Enter}'
		);

		expect(
			screen.getByText( /^You haven’t verified unverified@example.org, new@example.org yet/ )
		).toBeVisible();
	} );

	test( 'keeps the empty state when no domain supports forwarding', async () => {
		mockApi( { accounts: [] } );
		render( <EmailsAddForwarderScreen /> );

		expect(
			await screen.findByText( 'You do not have any domains eligible for email forwarding.' )
		).toBeVisible();
	} );
} );
