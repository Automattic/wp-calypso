import { siteAtomicTransferInitiateMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
import { useRef } from 'react';
import { useDispatch } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { errorNotice } from 'calypso/state/notices/actions';

interface StartTransferOptions {
	context: string;
	geoAffinity?: string;
	onSuccess: () => void;
}

/**
 * Starts the transfer from the customer's own click, before opening the page that waits for it.
 * That page doesn't start a transfer that a link asks for without confirming first, since anyone
 * can write such a link.
 */
export function useStartTransfer( siteId: number | null ) {
	const dispatch = useDispatch();
	const translate = useTranslate();
	const onSuccessRef = useRef< () => void >( undefined );
	const initiateMutation = siteAtomicTransferInitiateMutation( siteId ?? 0 );

	// The callbacks live on the mutation, not on `mutate()`, because TanStack Query drops the latter
	// once the component unmounts. The caller can unmount before the request answers: classic
	// Calypso swaps the button out as soon as its own status poll sees the new transfer.
	const { mutate, isPending } = useMutation( {
		...initiateMutation,
		onSuccess: async ( ...args ) => {
			await initiateMutation.onSuccess?.( ...args );
			const [ , { context } ] = args;
			dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_success', { context } ) );
			onSuccessRef.current?.();
		},
		onError: ( _error, { context } ) => {
			dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_failure', { context } ) );
			dispatch(
				errorNotice( translate( 'We couldn’t start moving your site. Please try again.' ) )
			);
		},
	} );

	const startTransfer = ( { context, geoAffinity, onSuccess }: StartTransferOptions ) => {
		if ( ! siteId ) {
			return;
		}

		onSuccessRef.current = onSuccess;
		dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_transfer', { context } ) );
		mutate( { context, geo_affinity: geoAffinity } );
	};

	return { startTransfer, isPending };
}
