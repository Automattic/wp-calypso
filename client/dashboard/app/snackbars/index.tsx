import { useQueryClient } from '@tanstack/react-query';
import { SnackbarList } from '@wordpress/components';
import { useSelect, useDispatch } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { Icon, published, error } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Snackbar, SnackbarMessage, SnackbarNotice } from './with-snackbar';
import type { Mutation } from '@tanstack/react-query';
import './style.scss';

const statusIcon: Record< string, React.JSX.Element > = {
	success: published,
	error,
};

export default function Snackbars() {
	const notices = useSelect( ( select ) => select( noticesStore ).getNotices(), [] );
	const { removeNotice, createSuccessNotice, createErrorNotice } = useDispatch( noticesStore );
	const queryClient = useQueryClient();

	// Displays snackbars which have been requested through the `meta` option of
	// the `useMutation` hook.
	useEffect( () => {
		// `useMutation()` hands each render's options to a mutation in flight, so its `meta`
		// can change before it settles. The message describes what the user did, so use the
		// snackbar it had when `mutate()` was called.
		const snackbarsAtStart = new WeakMap< Mutation, Snackbar< unknown, unknown, unknown > >();

		const show = ( result: SnackbarMessage | undefined, outcome: 'success' | 'error' ) => {
			if ( ! result ) {
				return;
			}
			const notice: SnackbarNotice = typeof result === 'string' ? { message: result } : result;
			const { message, status = outcome, icon, ...options } = notice;
			if ( ! message ) {
				return;
			}
			const create = status === 'error' ? createErrorNotice : createSuccessNotice;
			create( message, {
				...options,
				// @wordpress/notices types `icon` as `string | null`, but the runtime and the
				// list below take a ReactNode.
				...( icon ? { icon: icon as unknown as string } : {} ),
				type: 'snackbar',
			} );
		};

		return queryClient.getMutationCache().subscribe( ( event ) => {
			const { type, mutation } = event;
			if ( type === 'added' ) {
				const snackbar = mutation.meta?.snackbar;
				if ( snackbar ) {
					snackbarsAtStart.set( mutation, snackbar );
				}
			} else if ( type === 'updated' ) {
				const { variables } = mutation.state;
				const snackbar = snackbarsAtStart.get( mutation ) ?? mutation.meta?.snackbar;
				if ( event.action.type === 'success' ) {
					const success = snackbar?.success;
					show(
						typeof success === 'function' ? success( event.action.data, variables ) : success,
						'success'
					);
				} else if ( event.action.type === 'error' ) {
					const error = snackbar?.error;
					if ( typeof error === 'function' ) {
						show( error( event.action.error, variables ), 'error' );
					} else if ( typeof error === 'object' && 'source' in error ) {
						show(
							event.action.error.message || __( 'Something went wrong. Please try again.' ),
							'error'
						);
					} else {
						show( error, 'error' );
					}
				}
			}
		} );
	}, [ queryClient, createSuccessNotice, createErrorNotice ] );

	const snackbarNotices = notices
		.filter( ( { type } ) => type === 'snackbar' )
		.map( ( notice ) => {
			const { status } = notice;
			const icon = statusIcon[ status ];
			const statusClassName = status ? `is-${ status }` : undefined;

			return {
				...notice,
				className: statusClassName,
				icon: 'icon' in notice ? notice.icon : icon && <Icon icon={ icon } />,
			};
		} );

	// Portalled to <body> so it isn't inside the app root that `Modal` hides with
	// `aria-hidden`. Modal skips `aria-live` elements; `off` because `Snackbar`
	// announces itself via `speak()` and we don't want to hear it twice.
	return createPortal(
		<div aria-live="off">
			<SnackbarList
				notices={ snackbarNotices }
				className="dashboard-snackbars"
				onRemove={ removeNotice }
			/>
		</div>,
		document.body
	);
}
