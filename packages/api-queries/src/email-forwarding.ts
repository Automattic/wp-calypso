import {
	addEmailForwarder,
	deleteEmailForward,
	fetchEmailForwarders,
	resendVerifyEmailForward,
	updateEmailForward,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { userMailboxesQuery } from './email-list';
import { queryClient } from './query-client';

export const resendVerifyEmailForwardMutation = () => {
	return mutationOptions( {
		meta: { statId: 'email-fwd-verify-resend' },
		mutationFn: ( vars: { domainName: string; mailbox: string; destination: string } ) =>
			resendVerifyEmailForward( vars.domainName, vars.mailbox, vars.destination ),
	} );
};

export const deleteEmailForwardMutation = () => {
	return mutationOptions( {
		meta: { statId: 'email-fwd-delete' },
		mutationFn: ( vars: { domainName: string; mailbox: string; destination: string } ) =>
			deleteEmailForward( vars.domainName, vars.mailbox, vars.destination ),
		onSuccess: () => {
			queryClient.invalidateQueries( userMailboxesQuery() );
		},
	} );
};

export const updateEmailForwardMutation = () => {
	return mutationOptions( {
		meta: { statId: 'email-fwd-update' },
		mutationFn: ( vars: {
			domainName: string;
			mailbox: string;
			destination: string;
			newDestination: string;
		} ) =>
			updateEmailForward( vars.domainName, vars.mailbox, vars.destination, vars.newDestination ),
		onSuccess: () => {
			queryClient.invalidateQueries( userMailboxesQuery() );
		},
	} );
};

type ResponseError = {
	error:
		| 'destination_failed'
		| 'invalid_input'
		| 'not_valid_destination'
		| 'too_many_destinations'
		| 'exceeded_mailbox_forwards'
		| 'mailbox_too_long'
		| 'not_valid_mailbox'
		| 'empty_destination'
		| 'same_destination_domain'
		| 'forward_exists';
	message:
		| string
		| {
				error_message: string;
				index: number;
		  };
};

type Variables = {
	domain: string;
	mailbox: string;
	destinations: string[];
	redirectUrl?: string;
};

export const addEmailForwarderMutation = () =>
	mutationOptions< unknown, ResponseError, Variables >( {
		meta: { statId: 'email-fwd-add' },
		mutationFn: ( {
			domain,
			mailbox,
			destinations,
			redirectUrl,
		}: {
			domain: string;
			mailbox: string;
			destinations: string[];
			redirectUrl?: string;
		} ) => addEmailForwarder( domain, mailbox, destinations, redirectUrl ),
		onSuccess: () => {
			queryClient.resetQueries( userMailboxesQuery() );
			queryClient.invalidateQueries( {
				queryKey: [ 'domains' ],
				predicate: ( query ) =>
					Array.isArray( query.queryKey ) && query.queryKey[ 2 ] === 'email-forwarders',
			} );
		},
	} );

export const emailForwardersQuery = ( domainName: string ) =>
	queryOptions( {
		queryKey: [ 'domains', domainName, 'email-forwarders' ],
		queryFn: () => fetchEmailForwarders( domainName ),
	} );
