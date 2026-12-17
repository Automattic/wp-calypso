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
		expect(
			screen.queryByText( /set up an email forwarder to notanemail/i )
		).not.toBeInTheDocument();
		// Instead, an inline error explains the input is invalid.
		expect( screen.getByText( 'Please enter a valid email address.' ) ).toBeVisible();
		// The Save button stays disabled because there is no valid forwarding address.
		expect( screen.getByRole( 'button', { name: 'Save' } ) ).toBeDisabled();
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
		expect( screen.queryByText( 'Please enter a valid email address.' ) ).not.toBeInTheDocument();
	} );

	// DOTMSD-1477
	test( 'offers a domain the user cannot buy paid email for', async () => {
		mockApi( {
			accounts: [
				{
					account_type: EmailProvider.Forwarding,
					can_user_add_email: false,
					domains: [ { domain: DOMAIN } ],
				} as EmailAccount,
			],
		} );
		render( <EmailsAddForwarderScreen /> );

		expect( await screen.findByLabelText( 'Forward to' ) ).toBeVisible();
		expect( screen.getByRole( 'option', { name: DOMAIN } ) ).toBeInTheDocument();
		expect(
			screen.queryByText( 'You do not have any domains eligible for email forwarding.' )
		).not.toBeInTheDocument();
	} );

	test( 'offers support when the forwarder can’t be added', async () => {
		mockApi();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/domain-details/${ DOMAIN }/` )
			.reply( 200, {
				domain: DOMAIN,
				has_wpcom_nameservers: true,
				subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
			} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ DOMAIN }/dns` )
			.reply( 200, {
				records: [ { type: 'MX', name: `${ DOMAIN }.`, protected_field: true } ],
			} );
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
		await user.selectOptions( screen.getByLabelText( 'Domain' ), DOMAIN );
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

	test( 'keeps Save disabled until the DNS records load and replacing custom MX records is acknowledged', async () => {
		mockApi();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/domain-details/${ DOMAIN }/` )
			.reply( 200, {
				domain: DOMAIN,
				has_wpcom_nameservers: true,
				subtype: { id: DomainSubtype.DOMAIN_REGISTRATION, label: 'Domain Registration' },
			} );
		const dns = Promise.withResolvers< void >();
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/domains/${ DOMAIN }/dns` )
			.reply( 200, async () => {
				await dns.promise;
				return { records: [ { type: 'MX', name: `${ DOMAIN }.`, data: 'mx.example.net.' } ] };
			} );
		const user = userEvent.setup();
		const { queryClient } = render( <EmailsAddForwarderScreen /> );

		await user.type( await screen.findByLabelText( 'Email address' ), 'hello' );
		await user.selectOptions( screen.getByLabelText( 'Domain' ), DOMAIN );
		await user.type( screen.getByLabelText( 'Forward to' ), 'me@example.org{Enter}' );
		// Only the DNS request is still pending.
		await waitFor( () => expect( queryClient.isFetching() ).toBe( 1 ) );
		const save = screen.getByRole( 'button', { name: 'Save' } );
		expect( save ).toBeDisabled();

		dns.resolve();
		const acknowledge = await screen.findByRole( 'checkbox', {
			name: /replace my existing email configuration/,
		} );
		expect( save ).toBeDisabled();

		await user.click( acknowledge );
		expect( save ).toBeEnabled();
	} );

	test( 'keeps the empty state when no domain supports forwarding', async () => {
		mockApi( { accounts: [] } );
		render( <EmailsAddForwarderScreen /> );

		expect(
			await screen.findByText( 'You do not have any domains eligible for email forwarding.' )
		).toBeVisible();
	} );
} );
