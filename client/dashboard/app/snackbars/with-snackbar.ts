import type { ApiQueriesMutationMeta } from '@automattic/api-queries';
import type { UseMutationOptions } from '@tanstack/react-query';
import type { ReactNode } from 'react';

/**
 * A snackbar with more than a message.
 */
export interface SnackbarNotice {
	message: string;
	/**
	 * Keeps `{ source: 'server', … }` from type-checking as a notice: the server
	 * form takes no other fields.
	 */
	source?: never;
	/**
	 * Defaults to the outcome. Set `'error'` from `success` when the response
	 * reports a failure, like a 200 that lists what didn't save.
	 */
	status?: 'success' | 'error';
	/**
	 * Links or buttons on the snackbar, like one to contact support.
	 */
	actions?: Array< { label: string; url?: string; onClick?: () => void } >;
	/**
	 * Replaces any notice with the same id, instead of stacking a new one. The
	 * replacement keeps the snackbar on screen, so it also keeps the old one's
	 * dismiss timer.
	 */
	id?: string;
	/**
	 * Replaces the status icon.
	 */
	icon?: ReactNode;
}

/**
 * A snackbar's text, or a `SnackbarNotice` for more.
 */
export type SnackbarMessage = string | SnackbarNotice;

/**
 * The snackbars to show when a mutation settles. See `withSnackbar()`.
 */
export interface Snackbar< TData = unknown, TError = Error, TVariables = unknown > {
	/**
	 * Shown when the mutation succeeds: a message, or a function of the response and
	 * the variables that returns one, or `undefined` for no snackbar.
	 */
	success?:
		SnackbarMessage | ( ( data: TData, variables: TVariables ) => SnackbarMessage | undefined );
	/**
	 * Shown when the mutation fails. Prefer `{ source: 'server' }`: the error's own
	 * message, or a generic one when it is empty. Use a message when the server's text
	 * isn't fit for users, and a function of the error and the variables only when the
	 * snackbar depends on the error's code or the variables.
	 */
	error?:
		| SnackbarMessage
		| { source: 'server' }
		| ( ( error: TError, variables: TVariables ) => SnackbarMessage | undefined );
}

declare module '@automattic/api-queries' {
	interface ApiQueriesMutationMeta {
		snackbar?: Snackbar< unknown, unknown, unknown >;
	}
}

type SnackbarFor< T > =
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	T extends UseMutationOptions< infer TData, infer TError, infer TVariables, any >
		? Snackbar< TData, TError, TVariables >
		: Snackbar;

/**
 * Shows a snackbar when the mutation settles, from the app's mutation cache, so it
 * still shows if the component unmounts first. It merges into the factory's `meta`,
 * keeping fields like `statId`.
 *
 * A message is a string, or a `SnackbarNotice` object for `actions`, a custom `id`
 * or `icon`, or an error `status` from `success`. Either can come from a function of
 * the mutation's result; `undefined` shows no snackbar. Messages use the values from
 * the render that called `mutate()`, even if the component re-renders before it
 * settles, so an action's `onClick` can use them too.
 *
 * When call sites need different notices, build the message from the variables, or
 * give each call site its own `useMutation( withSnackbar( … ) )`. A value only the
 * call knows, like which setting changed, can go in the variables as an optional
 * field the request ignores.
 *
 * `withSnackbar()` only decides what users see; keep component work in `onSuccess`
 * and `onError`. When both depend on the same condition, check it in each.
 *
 * For `error`, prefer `{ source: 'server' }`: the error's own message, or a generic
 * one when it is empty. Use a message when the server's text isn't fit for users,
 * and a function only when the snackbar depends on the error's code or the
 * variables.
 * @example
 * useMutation(
 * 	withSnackbar( sitePHPVersionMutation( siteId ), {
 * 		success: ( _data, version ) =>
 * 			// translators: %s: PHP version
 * 			sprintf( __( 'PHP version changed to %s.' ), version ),
 * 		error: { source: 'server' },
 * 	} )
 * );
 * @example
 * useMutation(
 * 	withSnackbar( sitesImportMutation(), {
 * 		success: ( { failed } ) =>
 * 			failed.length
 * 				? { status: 'error', message: __( 'Some sites couldn’t be added.' ) }
 * 				: __( 'Sites added.' ),
 * 		error: {
 * 			message: __( 'Failed to add sites.' ),
 * 			actions: [ { label: __( 'Contact support' ), url: SUPPORT_URL } ],
 * 		},
 * 	} )
 * );
 */
export function withSnackbar< T extends { meta?: ApiQueriesMutationMeta } >(
	options: T,
	snackbar: SnackbarFor< T >
): T {
	// `meta` is shared by every mutation, so it can't keep this one's types. The
	// callbacks were checked against the factory, and the handler only ever calls
	// them with this mutation's own result.
	const stored = snackbar as Snackbar< unknown, unknown, unknown >;
	// eslint-disable-next-line no-restricted-syntax -- this is the merge the rule points at.
	return { ...options, meta: { ...options.meta, snackbar: stored } };
}
