import { siteAtomicTransferInitiateMutation } from '@automattic/api-queries';
import { useIsMutating, useMutation } from '@tanstack/react-query';
import { useTranslate } from 'i18n-calypso';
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
	const initiateMutation = siteAtomicTransferInitiateMutation( siteId ?? 0 );
	const { mutateAsync } = useMutation( initiateMutation );
	// Unlike the mutation's own `isPending`, this still sees the request after leaving the site and
	// coming back.
	const isPending = useIsMutating( { mutationKey: initiateMutation.mutationKey } ) > 0;

	const startTransfer = ( { context, geoAffinity, onSuccess }: StartTransferOptions ) => {
		if ( ! siteId ) {
			return;
		}

		dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_transfer', { context } ) );
		// The promise, unlike `mutate()` callbacks, still settles after the caller unmounts or moves on
		// to another site. Classic Calypso swaps the button out as soon as its own status poll sees the
		// new transfer, which can happen before the request answers.
		mutateAsync( { context, geo_affinity: geoAffinity } ).then(
			() => {
				dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_success', { context } ) );
				onSuccess();
			},
			() => {
				dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_failure', { context } ) );
				dispatch(
					errorNotice( translate( 'We couldn’t start moving your site. Please try again.' ) )
				);
			}
		);
	};

	return { startTransfer, isPending };
}
