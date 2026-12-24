/**
 * @vitest-environment jsdom
 */

import { EmailProvider } from '@automattic/api-core';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import nock from 'nock';
import { vi } from 'vitest';
import { renderLoaded } from '../../../../test-utils';
import EmailsScreen from '../index';
import type { DomainSummary, EmailAccount, TitanDkimStatus } from '@automattic/api-core';

vi.mock( '@automattic/calypso-config', async () => {
	const { default: actual, serverEnvId } = await vi.importActual<
		typeof import( '@automattic/calypso-config' )
	>( '@automattic/calypso-config' );
	const isEnabled = ( flag: string ) => flag === 'emails/titan-tiers' || actual.isEnabled( flag );
	const config = Object.assign( ( key: string ) => actual( key ), actual, { isEnabled } );
	return { ...config, default: config, serverEnvId };
} );

let mockSearch: { domainName?: string } = {};

vi.mock( '../route', async () => {
	const actual = await vi.importActual< typeof import( '../route' ) >( '../route' );
	return {
		...actual,
		emailsRoute: {
			...actual.emailsRoute,
			useSearch: () => mockSearch,
		},
	};
} );

const DOMAIN = 'cool.webrw.blog';

// A domain the current user administers but does not own, as returned by /all-domains.
const nonOwnedDomain = {
	domain: DOMAIN,
	blog_id: 1,
	blog_name: 'webrw',
	site_slug: 'webrw.blog',
	subtype: { id: 'domain_registration', label: 'Domain Registration' },
	current_user_is_owner: false,
} as DomainSummary;

const forwardingAccount = {
	account_type: EmailProvider.Forwarding,
	// The domain owner holds the subscription, so this user cannot buy paid email.
	can_user_add_email: false,
	status: 'active',
	warnings: [],
	domains: [ { domain: DOMAIN, is_primary: true } ],
	emails: [
		{
			mailbox: 'yea',
			domain: DOMAIN,
			target: 'someone@example.com',
			email_type: 'email_forward',
			role: 'standard',
			warnings: [],
		},
	],
} as unknown as EmailAccount;

function mockApi( {
	domains,
	accounts,
	dkimStatus = [],
}: {
	domains: DomainSummary[];
	accounts: EmailAccount[];
	dkimStatus?: TitanDkimStatus[];
} ) {
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.get( '/rest/v1.1/me/preferences' )
		.query( true )
		.reply( 200, { calypso_preferences: {} } );

	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1.2/all-domains' )
		.query( true )
		.reply( 200, { domains } );

	// The flag is what makes the endpoint report domains the user manages but doesn't own,
	// so match on it rather than accepting any query.
	nock( 'https://public-api.wordpress.com' )
		.get( '/rest/v1/me/mailboxes' )
		.query( ( q ) => q.include_all_managed_domains === 'true' )
		.reply( 200, accounts );

	return nock( 'https://public-api.wordpress.com' )
		.get( '/wpcom/v2/emails/titan/dkim-status' )
		.reply( 200, dkimStatus );
}

describe( '<EmailsScreen>', () => {
	beforeEach( () => {
		mockSearch = {};
	} );

	// DOTMSD-1477
	test( 'lists forwards on a domain the user administers but does not own', async () => {
		mockApi( { domains: [ nonOwnedDomain ], accounts: [ forwardingAccount ] } );
		await renderLoaded( <EmailsScreen /> );

		expect( await screen.findByText( `yea@${ DOMAIN }` ) ).toBeVisible();
		expect( screen.queryByText( 'You need a domain to set up email' ) ).not.toBeInTheDocument();
	} );

	// DOTMSD-1477
	test( 'does not claim the user has no domain when they only administer one', async () => {
		mockApi( { domains: [ nonOwnedDomain ], accounts: [] } );
		await renderLoaded( <EmailsScreen /> );

		expect( await screen.findByText( 'Set up email for your domain' ) ).toBeVisible();
		expect( screen.queryByText( 'You need a domain to set up email' ) ).not.toBeInTheDocument();
	} );

	test( 'shows the no-domain empty state when the user has only a default address', async () => {
		mockApi( {
			domains: [
				{
					...nonOwnedDomain,
					domain: 'webrw.wordpress.com',
					subtype: { id: 'default_address', label: 'Default Address' },
				} as DomainSummary,
			],
			accounts: [],
		} );
		await renderLoaded( <EmailsScreen /> );

		expect( await screen.findByText( 'You need a domain to set up email' ) ).toBeVisible();
	} );

	test( 'counts free mailboxes, not domains, in the unused mailbox notice', async () => {
		const titanAccount = {
			account_type: EmailProvider.Titan,
			can_user_add_email: true,
			status: 'active',
			maximum_mailboxes: 3,
			warnings: [ { warning_slug: 'unused_mailboxes', message: '' } ],
			domains: [ { domain: DOMAIN, is_primary: true } ],
			emails: [
				{
					mailbox: 'hello',
					domain: DOMAIN,
					email_type: 'email',
					role: 'standard',
					warnings: [],
				},
			],
		} as unknown as EmailAccount;
		mockApi( { domains: [ nonOwnedDomain ], accounts: [ titanAccount ] } );
		await renderLoaded( <EmailsScreen /> );

		expect(
			await screen.findByText( 'You have 2 free mailboxes waiting to be set up.' )
		).toBeVisible();
	} );

	test( 'shows the free mailbox notice instead of the missing DKIM record notice', async () => {
		const titanAccount = {
			account_type: EmailProvider.Titan,
			maximum_mailboxes: 2,
			warnings: [ { warning_slug: 'unused_mailboxes', message: '' } ],
			domains: [ { domain: DOMAIN, is_primary: true } ],
			emails: [
				{ mailbox: 'hello', domain: DOMAIN, email_type: 'email', role: 'standard', warnings: [] },
			],
		} as unknown as EmailAccount;
		mockApi( {
			domains: [ nonOwnedDomain ],
			accounts: [ titanAccount ],
			dkimStatus: [
				{
					domain: DOMAIN,
					status: 'missing',
					checked_at: '2026-11-10T21:00:00+00:00',
					record: { name: `titan1._domainkey.${ DOMAIN }`, type: 'TXT', data: 'v=DKIM1; k=rsa' },
				},
			],
		} );
		await renderLoaded( <EmailsScreen /> );

		expect(
			await screen.findByText( 'You have 1 free mailbox waiting to be set up.' )
		).toBeVisible();
		expect( screen.queryByText( `Add the DKIM record for ${ DOMAIN }` ) ).not.toBeInTheDocument();
	} );

	test( 'does not check DKIM records without a Professional Email domain', async () => {
		const dkimStatus = mockApi( { domains: [ nonOwnedDomain ], accounts: [ forwardingAccount ] } );
		await renderLoaded( <EmailsScreen /> );

		expect( await screen.findByText( `yea@${ DOMAIN }` ) ).toBeVisible();
		expect( dkimStatus.isDone() ).toBe( false );
	} );

	test( 'opens the DNS records from a Titan mailbox row action', async () => {
		const titanAccount = {
			account_type: EmailProvider.Titan,
			can_user_add_email: true,
			status: 'active',
			maximum_mailboxes: 1,
			warnings: [],
			domains: [ { domain: DOMAIN, is_primary: true } ],
			emails: [
				{ mailbox: 'hello', domain: DOMAIN, email_type: 'email', role: 'standard', warnings: [] },
			],
		} as unknown as EmailAccount;
		mockApi( { domains: [ nonOwnedDomain ], accounts: [ titanAccount ] } );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.2/domain-details/${ DOMAIN }/` )
			.reply( 200, nonOwnedDomain );
		nock( 'https://public-api.wordpress.com' )
			.get( `/wpcom/v2/emails/titan/${ DOMAIN }/dkim-record` )
			.reply( 200, { name: 'titan1._domainkey', type: 'TXT', data: 'v=DKIM1; p=abc' } );
		await renderLoaded( <EmailsScreen /> );

		await userEvent.click( await screen.findByRole( 'button', { name: 'Actions' } ) );
		await userEvent.click( await screen.findByRole( 'menuitem', { name: 'View DNS records…' } ) );

		expect(
			await screen.findByRole( 'dialog', { name: `DNS records for ${ DOMAIN }` } )
		).toBeVisible();
	} );

	describe( 'with a mailbox whose domain is no longer on WordPress.com', () => {
		const disconnectedAccount = ( warnings: { warning_slug: string }[] ) =>
			( {
				account_type: EmailProvider.Google,
				can_user_add_email: false,
				status: 'active',
				maximum_mailboxes: 1,
				warnings: warnings.map( ( w ) => ( {
					warning_type: 'action_required',
					message: '',
					...w,
				} ) ),
				domains: [ { domain: 'removed.example', is_primary: true } ],
				emails: [
					{
						mailbox: 'hello',
						domain: 'removed.example',
						email_type: 'email',
						role: 'standard',
						warnings: [],
					},
				],
			} ) as unknown as EmailAccount;

		test( 'shows the mailbox as not connected', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [ disconnectedAccount( [ { warning_slug: 'domain_not_connected' } ] ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'hello@removed.example' ) ).toBeVisible();
			expect( screen.getByText( 'Domain removed' ) ).toBeVisible();
		} );

		test( 'prefers the not connected status over pending Google terms', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [
					disconnectedAccount( [
						{ warning_slug: 'google_pending_tos_acceptance' },
						{ warning_slug: 'domain_not_connected' },
					] ),
				],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'Domain removed' ) ).toBeVisible();
			expect( screen.queryByText( 'Action required' ) ).not.toBeInTheDocument();
		} );

		test( 'lists the mailbox instead of the no-domain state when the user has no domains', async () => {
			mockApi( {
				domains: [],
				accounts: [ disconnectedAccount( [ { warning_slug: 'domain_not_connected' } ] ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'hello@removed.example' ) ).toBeVisible();
			expect( screen.queryByText( 'You need a domain to set up email' ) ).not.toBeInTheDocument();
		} );

		test( 'can filter by the removed domain', async () => {
			mockSearch = { domainName: 'removed.example' };
			mockApi( {
				domains: [],
				accounts: [ disconnectedAccount( [ { warning_slug: 'domain_not_connected' } ] ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect(
				await screen.findByRole( 'button', { name: 'Domain includes: removed.example' } )
			).toBeVisible();
		} );

		test( 'hides Titan actions that need the domain', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [
					{
						...disconnectedAccount( [ { warning_slug: 'domain_not_connected' } ] ),
						account_type: EmailProvider.Titan,
						product_slug: 'wp_titan_mail_premium_yearly',
					} as EmailAccount,
				],
			} );
			await renderLoaded( <EmailsScreen /> );

			await userEvent.click( await screen.findByRole( 'button', { name: 'Actions' } ) );
			expect( await screen.findByRole( 'menuitem', { name: /^Delete mailbox/ } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'menuitem', { name: /^Manage all mailboxes/ } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: /^Upgrade mailbox/ } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'menuitem', { name: /^View DNS records/ } )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'with a Titan mailbox', () => {
		const titanAccount = ( mailbox: Record< string, unknown > ) =>
			( {
				account_type: EmailProvider.Titan,
				can_user_add_email: true,
				status: 'active',
				maximum_mailboxes: 1,
				warnings: [],
				domains: [ { domain: DOMAIN, is_primary: true } ],
				emails: [
					{
						mailbox: 'hello',
						domain: DOMAIN,
						email_type: 'email',
						role: 'standard',
						warnings: [],
						...mailbox,
					},
				],
			} ) as unknown as EmailAccount;

		const refusedMessage =
			'This mailbox is suspended, so we could not delete it. Please contact support.';

		test( 'shows no deletion warning on a mailbox without warnings', async () => {
			mockApi( { domains: [ nonOwnedDomain ], accounts: [ titanAccount( {} ) ] } );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( `hello@${ DOMAIN }` ) ).toBeVisible();
			expect( screen.getByText( 'Active' ) ).toBeVisible();
			expect( screen.queryByText( 'Action required' ) ).not.toBeInTheDocument();
		} );

		test( 'shows the deletion refused message and still offers to delete', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [
					titanAccount( {
						warnings: [
							{
								warning_type: 'action_required',
								warning_slug: 'deletion_refused',
								message: refusedMessage,
							},
						],
					} ),
				],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'Action required' ) ).toBeVisible();

			await userEvent.hover( screen.getByRole( 'button', { name: 'More information' } ) );
			expect( await screen.findByText( refusedMessage ) ).toBeVisible();

			await userEvent.click( screen.getByRole( 'button', { name: 'Actions' } ) );
			expect( await screen.findByRole( 'menuitem', { name: /^Delete mailbox/ } ) ).toBeVisible();
		} );

		test( 'hides the delete action on a mailbox that is pending deletion', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [ titanAccount( { status: 'pending_deletion' } ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'Pending deletion' ) ).toBeVisible();

			await userEvent.click( screen.getByRole( 'button', { name: 'Actions' } ) );
			expect( await screen.findByRole( 'menuitem', { name: /^View DNS records/ } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'menuitem', { name: /^Delete mailbox/ } )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'with Titan tiers', () => {
		const titanAccountWithSlug = ( productSlug: string ) =>
			( {
				account_type: EmailProvider.Titan,
				product_slug: productSlug,
				can_user_add_email: true,
				status: 'active',
				maximum_mailboxes: 1,
				warnings: [],
				domains: [ { domain: DOMAIN, is_primary: true } ],
				emails: [
					{ mailbox: 'hello', domain: DOMAIN, email_type: 'email', role: 'standard', warnings: [] },
				],
			} ) as unknown as EmailAccount;

		test( 'shows the mailbox plan and offers an upgrade', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [ titanAccountWithSlug( 'wp_titan_mail_premium_yearly' ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByRole( 'columnheader', { name: /Plan/ } ) ).toBeVisible();
			expect( screen.getByText( 'Plus' ) ).toBeVisible();

			await userEvent.click( screen.getByRole( 'button', { name: 'Actions' } ) );
			expect( await screen.findByRole( 'menuitem', { name: 'Upgrade mailbox' } ) ).toBeVisible();
		} );

		test( 'shows Business Starter for Google Workspace mailboxes', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [
					{
						...titanAccountWithSlug( 'wp_google_workspace_business_starter_yearly' ),
						account_type: EmailProvider.Google,
					} as EmailAccount,
				],
			} );
			await renderLoaded( <EmailsScreen /> );

			expect( await screen.findByText( 'Business Starter' ) ).toBeVisible();
		} );

		test( 'does not offer an upgrade on the highest plan', async () => {
			mockApi( {
				domains: [ nonOwnedDomain ],
				accounts: [ titanAccountWithSlug( 'wp_titan_mail_ultra_yearly' ) ],
			} );
			await renderLoaded( <EmailsScreen /> );

			await userEvent.click( await screen.findByRole( 'button', { name: 'Actions' } ) );
			expect( await screen.findByRole( 'menuitem', { name: 'View DNS records…' } ) ).toBeVisible();
			expect(
				screen.queryByRole( 'menuitem', { name: 'Upgrade mailbox' } )
			).not.toBeInTheDocument();
		} );
	} );
} );
