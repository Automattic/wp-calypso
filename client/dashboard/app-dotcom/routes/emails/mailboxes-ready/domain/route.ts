import { EmailBox } from '@automattic/api-core';
import { domainQuery, mailboxAccountsQuery, queryClient } from '@automattic/api-queries';
import { createLazyRoute, createRoute } from '@tanstack/react-router';
import { __ } from '@wordpress/i18n';
import { accountHasWarningWithSlug } from '../../../../../utils/email-utils';
import { emailsRoute, redirectIfInvalidDomain } from '../../route';

export const emailsMailboxesReadyRoute = createRoute( {
	head: ( { loaderData }: { loaderData?: { emails: EmailBox[]; status: string } } ) => {
		let title;
		if ( loaderData?.status === 'ready' ) {
			title =
				1 === loaderData?.emails.length
					? __( 'Your mailbox is ready!' )
					: __( 'Your mailboxes are ready!' );
		} else {
			title =
				1 === loaderData?.emails.length
					? __( 'Your mailbox is almost ready!' )
					: __( 'Your mailboxes are almost ready!' );
		}
		return { meta: [ { title } ] };
	},
	getParentRoute: () => emailsRoute,
	path: 'mailboxes-ready/$domain',
	beforeLoad: async ( { params: { domain: domainName } } ) => {
		await redirectIfInvalidDomain( domainName );
	},
	loader: async ( { location, params: { domain: domainName } } ) => {
		const search: Record< string, string > = location.search;
		const mailboxes = search.mailboxes?.split( ',' ) ?? [];

		// Intentional call to `fetchQuery` instead of `ensureQueryData` to bypass cache and always fetch fresh data.
		const domain = await queryClient.fetchQuery( domainQuery( domainName ) );
		const mailboxAccounts = await queryClient.fetchQuery(
			mailboxAccountsQuery( domain.blog_id, domainName )
		);

		const mailboxAccount = mailboxAccounts.find(
			( mailboxAccount ) => mailboxAccount.account_type !== 'email_forwarding'
		);
		const emails =
			mailboxAccount?.emails.filter( ( { mailbox } ) => mailboxes.includes( mailbox ) ) ?? [];

		let status;
		if (
			mailboxAccount?.account_type === 'google_workspace' &&
			accountHasWarningWithSlug( 'google_pending_tos_acceptance', mailboxAccount )
		) {
			status = 'google_pending_tos_acceptance';
		} else if (
			mailboxAccount?.account_type === 'google_workspace' &&
			domain.google_apps_subscription?.status === 'unknown'
		) {
			status = 'google_configuring';
		} else {
			status = 'ready';
		}

		return {
			mailboxAccount,
			emails,
			status,
		};
	},
} ).lazy( () =>
	import( '.' ).then( ( d ) =>
		createLazyRoute( 'emails-mailboxes-ready' )( {
			component: d.default,
		} )
	)
);
