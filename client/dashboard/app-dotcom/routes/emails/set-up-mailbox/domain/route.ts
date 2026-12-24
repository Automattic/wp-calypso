import { domainQuery, mailboxAccountsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { dashboardRedirect } from '../../../../../app/router/redirect';
import { emailsRoute, redirectIfInvalidDomain } from '../../route';

export const emailsSetUpMailboxRoute = createRoute( {
	head: () => ( {
		meta: [
			{
				title: __( 'Set Up Mailbox' ),
			},
		],
	} ),
	getParentRoute: () => emailsRoute,
	path: 'set-up-mailbox/$domain',
	beforeLoad: async ( { cause, params: { domain: domainName } } ) => {
		if ( cause === 'preload' ) {
			return;
		}

		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );

		await redirectIfInvalidDomain( domainName );

		// Intentional call to `fetchQuery`: stale cached accounts can hide a free mailbox and redirect away.
		const existingMailboxes = await queryClient.fetchQuery(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		const unusedMailboxesCount = existingMailboxes?.some(
			( mailbox ) =>
				mailbox.warnings.some( ( w ) => w.warning_slug === 'unused_mailboxes' ) &&
				mailbox.maximum_mailboxes - ( mailbox.emails.length || 0 )
		);

		const hasUnusedMailbox = !! unusedMailboxesCount;

		if ( ! hasUnusedMailbox ) {
			throw dashboardRedirect( {
				to: emailsRoute.fullPath,
				search: {
					domainName,
				},
			} );
		}
	},
	loader: async ( { params: { domain: domainName } } ) => {
		const domain = await queryClient.ensureQueryData( domainQuery( domainName ) );
		const mailboxAccounts = await queryClient.ensureQueryData(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		await Promise.all( [ domain, mailboxAccounts ] );
	},
} ).lazy( () =>
	import( '../../add-mailbox/domain/provider/interval' ).then( ( d ) =>
		createLazyRoute( 'emails-set-up-mailbox' )( {
			component: d.default,
		} )
	)
);
