import { EmailProvider } from '@automattic/api-core';
import { mapMailboxToEmail } from '../mailbox-to-email-mapper';
import type { EmailAccount, EmailBox } from '@automattic/api-core';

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

const googlePendingTos = {
	warning_type: 'warning',
	warning_slug: 'google_pending_tos_acceptance',
	message: 'Pending terms of service',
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

	test.each( [
		[ 'suspended', false, [] ],
		[ 'expired', true, [] ],
		[ 'suspended', false, [ unusedMailboxes ] ],
		[ 'expired', true, [ unusedMailboxes ] ],
		[ 'suspended', false, [ domainNotConnected, mxRecordsMissing ] ],
		[ 'expired', true, [ domainNotConnected, mxRecordsMissing ] ],
	] )(
		'shows a suspended mailbox as %s when subscription_expired is %s and the warnings are %j',
		( status, subscriptionExpired, warnings ) => {
			const email = mapMailboxToEmail( box, {
				...account,
				status: 'suspended',
				subscription_expired: subscriptionExpired,
				warnings,
			} );

			expect( email.status ).toBe( status );
		}
	);

	test( 'tells that the domain of a suspended mailbox is removed', () => {
		const email = mapMailboxToEmail( box, {
			...account,
			status: 'suspended',
			warnings: [ domainNotConnected ],
		} );

		expect( email.isDomainRemoved ).toBe( true );
	} );

	test( 'uses the pending terms status of a suspended Google account', () => {
		const email = mapMailboxToEmail( box, {
			...account,
			account_type: EmailProvider.Google,
			status: 'suspended',
			warnings: [ googlePendingTos ],
		} );

		expect( email.status ).toBe( 'google_pending_tos_acceptance' );
	} );

	test( 'keeps the unused mailboxes status when the account is active', () => {
		const email = mapMailboxToEmail( box, { ...account, warnings: [ unusedMailboxes ] } );

		expect( email.status ).toBe( 'unused_mailboxes' );
	} );
} );
