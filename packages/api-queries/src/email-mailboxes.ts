import {
	createTitanMailbox,
	deleteTitanMailbox,
	fetchDomainMailboxAccounts,
	fetchMailboxes,
	fetchTitanControlPanelAutoLoginUrl,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userMailboxesQuery } from './email-list';
import { queryClient } from './query-client';
import type { TitanControlPanelContext } from '@automattic/api-core';

export const mailboxesQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'mailboxes', siteId ],
		queryFn: () => fetchMailboxes( siteId ),
	} );

export const mailboxAccountsQuery = ( siteId: number, domain: string ) =>
	queryOptions( {
		queryKey: [ 'mailboxes', siteId, domain ],
		queryFn: () => fetchDomainMailboxAccounts( siteId, domain ),
		enabled: Boolean( siteId ),
	} );

export const createTitanMailboxMutation = () => {
	return mutationOptions( {
		meta: { statId: 'titan-mailbox-create' },
		mutationFn: ( vars: {
			domainName: string;
			isAdmin: boolean;
			mailbox: string;
			name: string;
			password: string;
			passwordResetEmail: string;
		} ) =>
			createTitanMailbox( {
				domainName: vars.domainName,
				isAdmin: vars.isAdmin,
				mailbox: vars.mailbox,
				name: vars.name,
				password: vars.password,
				passwordResetEmail: vars.passwordResetEmail,
			} ),
		onSuccess: () => {
			queryClient.resetQueries( userMailboxesQuery() );
			queryClient.invalidateQueries( { queryKey: [ 'mailboxes' ] } );
		},
	} );
};

/**
 * Modelled as a mutation rather than a query because the returned URL carries a
 * short-lived, single-use login token that must never be served from cache.
 */
export const titanControlPanelAutoLoginUrlMutation = () => {
	return mutationOptions( {
		meta: { statId: 'titan-cpanel-url-fetch' },
		mutationFn: ( vars: { orderId: number; context?: TitanControlPanelContext } ) =>
			fetchTitanControlPanelAutoLoginUrl( vars.orderId, vars.context ),
	} );
};

const MAILBOX_DELETION_REFETCH_DELAY = 5000;

export const deleteTitanMailboxMutation = () => {
	return mutationOptions( {
		meta: { statId: 'titan-mailbox-delete' },
		mutationFn: ( vars: { domainName: string; mailbox: string } ) =>
			deleteTitanMailbox( vars.domainName, vars.mailbox ),
		onSuccess: ( _data, vars ) => {
			// The mailbox is deleted in the background, so show it as pending deletion
			// now and refetch once the deletion has had time to finish.
			queryClient.setQueryData( userMailboxesQuery().queryKey, ( accounts ) =>
				accounts?.map( ( account ) => ( {
					...account,
					emails: account.emails.map( ( box ) =>
						box.domain === vars.domainName && box.mailbox === vars.mailbox
							? { ...box, status: 'pending_deletion' as const }
							: box
					),
				} ) )
			);
			setTimeout( () => {
				queryClient.invalidateQueries( userMailboxesQuery() );
			}, MAILBOX_DELETION_REFETCH_DELAY );
			queryClient.invalidateQueries( { queryKey: [ 'mailboxes' ] } );
		},
	} );
};
