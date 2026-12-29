import { EmailProvider } from '@automattic/api-core';
import { mapMailboxToEmail } from '../mailbox-to-email-mapper';
import type { EmailAccount, EmailBox, Purchase } from '@automattic/api-core';

const box: EmailBox = {
	mailbox: 'info',
	domain: 'example.com',
	email_type: 'email',
	role: 'standard',
	warnings: [],
};

const account: EmailAccount = {
	account_type: EmailProvider.Titan,
	account_id: 1,
	product_slug: 'wp_titan_mail_yearly',
	maximum_mailboxes: 1,
	subscription_id: 1,
	domains: [],
	warnings: [],
	emails: [ box ],
	status: 'active',
	can_user_add_email: true,
};

const domainNotConnected = {
	warning_type: 'error',
	warning_slug: 'domain_not_connected',
	message: 'Domain not connected',
};

const mxRecordsMissing = {
	warning_type: 'error',
	warning_slug: 'mx_records_missing',
	message: 'MX records missing',
};

const unverifiedForwards = {
	warning_type: 'warning',
	warning_slug: 'unverified_forwards',
	message: 'Unverified forwards',
};

const domainActivating = {
	warning_type: 'warning',
	warning_slug: 'domain_activating',
	message: 'Domain activating',
};

const unusedMailboxes = {
	warning_type: 'notice',
	warning_slug: 'unused_mailboxes',
	message: 'Unused mailboxes',
};

describe( 'mapMailboxToEmail', () => {
	test( 'uses the status of a warning', () => {
		const email = mapMailboxToEmail( box, { ...account, warnings: [ domainNotConnected ] } );

		expect( email.status ).toBe( 'domain_not_connected' );
	} );

	test( 'uses the MX records missing status before the domain not connected status', () => {
		const email = mapMailboxToEmail( box, {
			...account,
			warnings: [ domainNotConnected, mxRecordsMissing ],
		} );

		expect( email.status ).toBe( 'mx_records_missing' );
	} );

	test( 'keeps the pending deletion status of a mailbox when the account has a warning', () => {
		const email = mapMailboxToEmail(
			{ ...box, status: 'pending_deletion' },
			{ ...account, warnings: [ domainNotConnected ] }
		);

		expect( email.status ).toBe( 'pending_deletion' );
	} );

	test( 'uses the activating status of a forward whose mailbox has a domain activating warning', () => {
		const forward = { ...box, warnings: [ domainActivating ] };
		const email = mapMailboxToEmail( forward, {
			...account,
			account_type: EmailProvider.Forwarding,
			emails: [ forward ],
		} );

		expect( email.status ).toBe( 'domain_activating' );
	} );

	test( 'uses the unverified forwards status before the domain activating status', () => {
		const forward = { ...box, warnings: [ unverifiedForwards, domainActivating ] };
		const email = mapMailboxToEmail( forward, {
			...account,
			account_type: EmailProvider.Forwarding,
			emails: [ forward ],
		} );

		expect( email.status ).toBe( 'unverified_forwards' );
	} );

	test( 'uses the activating status of a verified forward when another forward on the domain is unverified', () => {
		const verifiedForward = { ...box, warnings: [ domainActivating ] };
		const unverifiedForward = {
			...box,
			mailbox: 'sales',
			warnings: [ unverifiedForwards, domainActivating ],
		};
		const email = mapMailboxToEmail( verifiedForward, {
			...account,
			account_type: EmailProvider.Forwarding,
			emails: [ verifiedForward, unverifiedForward ],
		} );

		expect( email.status ).toBe( 'domain_activating' );
	} );

	test( 'shows a suspended mailbox as suspended while its subscription has not expired', () => {
		const purchase = {
			ID: 1,
			expiry_status: 'active',
			subscription_status: 'active',
		} as Purchase;
		const email = mapMailboxToEmail( box, { ...account, status: 'suspended' }, [ purchase ] );

		expect( email.status ).toBe( 'suspended' );
	} );

	test( 'shows a suspended mailbox as expired once its subscription has expired', () => {
		const purchase = {
			ID: 1,
			expiry_status: 'expired',
			subscription_status: 'active',
		} as Purchase;
		const email = mapMailboxToEmail( box, { ...account, status: 'suspended' }, [ purchase ] );

		expect( email.status ).toBe( 'expired' );
	} );

	test( 'shows a suspended mailbox as suspended when its purchase is not found', () => {
		const email = mapMailboxToEmail( box, { ...account, status: 'suspended' }, [] );

		expect( email.status ).toBe( 'suspended' );
	} );

	test.each( [
		[ 'suspended', 'active' ],
		[ 'expired', 'expired' ],
	] as const )(
		'shows a mailbox as %s when the account also has unused mailboxes',
		( status, expiryStatus ) => {
			const purchase = {
				ID: 1,
				expiry_status: expiryStatus,
				subscription_status: 'active',
			} as Purchase;
			const email = mapMailboxToEmail(
				box,
				{ ...account, status: 'suspended', warnings: [ unusedMailboxes ] },
				[ purchase ]
			);

			expect( email.status ).toBe( status );
		}
	);

	test( 'keeps the unused mailboxes status when the account is active', () => {
		const email = mapMailboxToEmail( box, { ...account, warnings: [ unusedMailboxes ] } );

		expect( email.status ).toBe( 'unused_mailboxes' );
	} );
} );
