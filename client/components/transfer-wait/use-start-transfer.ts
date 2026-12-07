import { siteAtomicTransferInitiateMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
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
	const { mutate, isPending } = useMutation( siteAtomicTransferInitiateMutation( siteId ?? 0 ) );

	const startTransfer = ( { context, geoAffinity, onSuccess }: StartTransferOptions ) => {
		if ( ! siteId ) {
			return;
		}

		dispatch( recordTracksEvent( 'calypso_automated_transfer_initiate_transfer', { context } ) );
		mutate(
			{ context, geo_affinity: geoAffinity },
			{
				onSuccess: () => {
					dispatch(
						recordTracksEvent( 'calypso_automated_transfer_initiate_success', { context } )
					);
					onSuccess();
				},
				onError: () => {
					dispatch(
						recordTracksEvent( 'calypso_automated_transfer_initiate_failure', { context } )
					);
					dispatch(
						errorNotice( translate( 'We couldn’t start moving your site. Please try again.' ) )
					);
				},
			}
		);
	};

	return { startTransfer, isPending };
}
