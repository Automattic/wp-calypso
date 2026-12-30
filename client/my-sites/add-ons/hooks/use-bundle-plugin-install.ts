import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import wpcomRequest from 'wpcom-proxy-request';
import { useCorePluginsQuery } from 'calypso/data/plugins/use-core-plugins-query';
import {
	getSiteTransferStatusQueryKey,
	useSiteTransferStatusQuery,
} from 'calypso/landing/stepper/hooks/use-site-transfer-status-query';
import { useDispatch } from 'calypso/state';
import { transferStates } from 'calypso/state/automated-transfer/constants';
import { requestSite } from 'calypso/state/sites/actions';
import type { SiteId } from 'calypso/types';

export const POLL_INTERVAL_MS = 5 * 1000;
export const POLL_TIMEOUT_MS = 2 * 60 * 1000;
export const TRANSFER_TIMEOUT_MS = 5 * 60 * 1000;

interface InstallResponse {
	status: 'installed' | 'in_progress' | 'transferring';
	slug: string;
	transfer_id?: number;
}

interface InstallError {
	code?: string;
	message?: string;
}

export type BundlePluginInstallState =
	'loading' | 'unknown' | 'not-installed' | 'installing' | 'installed' | 'blocked' | 'stuck';

// The answer of the plugins endpoint for a site that is not Atomic. Such a site has no plugins.
const NO_PLUGINS_ERROR_CODE = 'rest_cannot_view_plugins';

// The answer of the install endpoint while the site's transfer is stuck.
const TRANSFER_STALLED_ERROR_CODE = 'woo_bundle_transfer_stalled';

const getInstallStarterQueryKey = ( siteId: SiteId ) => [ 'woo-bundle-install-starter', siteId ];
const getInstallMutationKey = ( siteId: SiteId ) => [ 'woo-bundle-install', siteId ];
const getTransferAwaitedQueryKey = ( siteId: SiteId ) => [ 'woo-bundle-transfer-awaited', siteId ];

const transferCompletedStates: ReadonlyArray< string | null | undefined > = [
	transferStates.COMPLETE,
	transferStates.COMPLETED,
];

const transferFailedStates: ReadonlyArray< string | null | undefined > = [
	transferStates.ERROR,
	transferStates.FAILURE,
	transferStates.REVERTED,
];

/**
 * Installs one plugin of the plan's WooCommerce extensions bundle, and reads the plugin's
 * installed state from the site's plugins.
 */
export function useBundlePluginInstall( siteId: SiteId, pluginSlug: string ) {
	const dispatch = useDispatch();
	const queryClient = useQueryClient();
	const plugins = useCorePluginsQuery( siteId );
	const { refetch } = plugins;
	// Any status counts: a plugin the owner deactivated is still on the site, so the card must not
	// offer to install it again.
	const isPluginInstalled = !! plugins.data?.some(
		// The `plugin` field is `<directory>/<main file>`, and the directory is the slug.
		( plugin ) => plugin.plugin.split( '/' )[ 0 ] === pluginSlug
	);
	// Without the plugins, the card cannot tell a missing plugin from one the owner deactivated,
	// and an install request would activate the second one again.
	const hasPluginsRequestFailed =
		plugins.isError &&
		plugins.data === undefined &&
		( plugins.error as { code?: string } | null )?.code !== NO_PLUGINS_ERROR_CODE;
	const isSimpleSite =
		( plugins.error as { code?: string } | null )?.code === NO_PLUGINS_ERROR_CODE;
	const transfer = useSiteTransferStatusQuery( siteId );
	// Each card has its own hook state, so the cards of a site share through the query cache which
	// card started the install. The value lives as long as the page: a reload loses it.
	const { data: installStarterSlug, dataUpdatedAt: installStartedAt } = useQuery< string | null >( {
		queryKey: getInstallStarterQueryKey( siteId ),
		queryFn: () => null,
		initialData: null,
		staleTime: Infinity,
		enabled: false,
		meta: { persist: false },
	} );
	// The starter card's wait for its transfer, shared so that the other cards stay blocked until a
	// status read reports the transfer. That read can come several polls after the response.
	const { data: isTransferAwaited } = useQuery< boolean >( {
		queryKey: getTransferAwaitedQueryKey( siteId ),
		queryFn: () => false,
		initialData: false,
		staleTime: Infinity,
		enabled: false,
		meta: { persist: false },
	} );

	const [ isPolling, setIsPolling ] = useState( false );
	const [ isPollingAfterTransfer, setIsPollingAfterTransfer ] = useState( false );
	const [ hasTimedOut, setHasTimedOut ] = useState( false );
	const [ transferWaitStartedAt, setTransferWaitStartedAt ] = useState< number | null >( null );
	const [ awaitedTransferId, setAwaitedTransferId ] = useState< number | null >( null );
	const [ hasTransferFailed, setHasTransferFailed ] = useState( false );
	const [ hasTransferTimedOut, setHasTransferTimedOut ] = useState( false );
	const [ stalledErrorAt, setStalledErrorAt ] = useState( 0 );
	const isWaitingForTransfer = transferWaitStartedAt !== null;

	const mutation = useMutation< InstallResponse, InstallError >( {
		mutationKey: getInstallMutationKey( siteId ),
		mutationFn: () =>
			wpcomRequest< InstallResponse >( {
				path: `/sites/${ siteId }/woo-bundle-extensions/${ pluginSlug }`,
				apiNamespace: 'wpcom/v2',
				method: 'POST',
			} ),
		onSuccess: ( response ) => {
			if ( response.status === 'in_progress' ) {
				setIsPolling( true );
			}
			if ( response.status === 'transferring' ) {
				queryClient.setQueryData( getTransferAwaitedQueryKey( siteId ), true );
				setHasTransferTimedOut( false );
				setTransferWaitStartedAt( Date.now() );
				setAwaitedTransferId( response.transfer_id ?? null );
				// The cached status can be `none` from the page load, after the status query has
				// stopped polling, so the query would not see the new transfer by itself.
				queryClient.invalidateQueries( {
					queryKey: getSiteTransferStatusQueryKey( siteId ),
				} );
			}
		},
		onError: ( error ) => {
			// The status query can have stopped polling before the transfer got stuck.
			if ( error.code === TRANSFER_STALLED_ERROR_CODE ) {
				setStalledErrorAt( Date.now() );
				// A read already in flight can be older than the error. Without the cancel, a first read
				// would be joined, not replaced.
				const queryKey = getSiteTransferStatusQueryKey( siteId );
				queryClient
					.cancelQueries( { queryKey } )
					.then( () => queryClient.invalidateQueries( { queryKey } ) );
			}
		},
		onSettled: () => {
			refetch( { cancelRefetch: false } );
		},
	} );

	useEffect( () => {
		if ( ! isPolling ) {
			return;
		}

		// Both cards share the plugins query. A default refetch cancels the request in flight, so a
		// poll slower than the gap between two refetches would never land.
		const interval = setInterval( () => refetch( { cancelRefetch: false } ), POLL_INTERVAL_MS );
		const timeout = setTimeout( () => {
			setIsPolling( false );
			setHasTimedOut( true );
		}, POLL_TIMEOUT_MS );

		return () => {
			clearInterval( interval );
			clearTimeout( timeout );
		};
	}, [ isPolling, refetch ] );

	useEffect( () => {
		if ( isPolling && isPluginInstalled ) {
			setIsPolling( false );
		}
	}, [ isPolling, isPluginInstalled ] );

	// A transfer reports `completed` once its last job is queued, so the read at that moment can
	// still get the Simple site. The plugin poll ends after the site answers as Atomic, or times out.
	useEffect( () => {
		if ( isPollingAfterTransfer && ! isPolling ) {
			setIsPollingAfterTransfer( false );
			dispatch( requestSite( siteId ) );
		}
	}, [ isPollingAfterTransfer, isPolling, dispatch, siteId ] );

	// The wait ends on a completed or failed status, on its timeout, or when the card unmounts.
	useEffect( () => {
		if ( ! isWaitingForTransfer ) {
			return;
		}

		return () => {
			queryClient.setQueryData( getTransferAwaitedQueryKey( siteId ), false );
		};
	}, [ isWaitingForTransfer, queryClient, siteId ] );

	// The status query stops polling when its own deadline passes, and a retry of the same
	// transfer does not restart that deadline. The wait needs a poll that lasts as long as it does.
	const { refetch: refetchTransfer } = transfer;
	useEffect( () => {
		if ( ! isWaitingForTransfer ) {
			return;
		}

		const interval = setInterval(
			() => refetchTransfer( { cancelRefetch: false } ),
			POLL_INTERVAL_MS
		);

		return () => clearInterval( interval );
	}, [ isWaitingForTransfer, refetchTransfer ] );

	const transferStatus = transfer.data?.status;
	const transferStatusReadAt = transfer.dataUpdatedAt;
	const readTransferId = transfer.data?.transferId ?? null;
	useEffect( () => {
		// A status read before the response belongs to an earlier transfer, or to none.
		if ( transferWaitStartedAt === null || transferStatusReadAt <= transferWaitStartedAt ) {
			return;
		}

		// A read after the response can still return the site's previous transfer, when the
		// database replica it came from does not have the new transfer yet.
		if (
			awaitedTransferId !== null &&
			readTransferId !== null &&
			readTransferId !== awaitedTransferId
		) {
			return;
		}

		if ( transferCompletedStates.includes( transferStatus ) ) {
			setTransferWaitStartedAt( null );
			setIsPolling( true );
			setIsPollingAfterTransfer( true );
			// The rest of Calypso reads the site from Redux, which still has the Simple site.
			dispatch( requestSite( siteId ) );
		} else if ( transferFailedStates.includes( transferStatus ) ) {
			setTransferWaitStartedAt( null );
			setHasTransferFailed( true );
		}
	}, [
		transferWaitStartedAt,
		transferStatus,
		transferStatusReadAt,
		awaitedTransferId,
		readTransferId,
		dispatch,
		siteId,
	] );

	const hasStalledError = mutation.error?.code === TRANSFER_STALLED_ERROR_CODE;
	// The endpoint measures the age of the transfer, so a revert of an older transfer always reads
	// as stuck.
	const isTransferStuck =
		hasStalledError ||
		( !! transfer.data?.isStuck && transferStatus !== transferStates.RELOCATING_REVERT );

	// After its own transfer timed out, the card offers Install again, even if the status still
	// reads as a transfer in progress.
	const isSiteTransferring =
		!! transfer.data?.isTransferring && ! isTransferStuck && ! hasTransferTimedOut;

	// Only the card that gets the `transferring` response resets its own timer. When another card
	// starts an install, this card must wait for that transfer again, also after its own timer fired.
	useEffect( () => {
		if ( installStarterSlug !== null && installStarterSlug !== pluginSlug ) {
			setHasTransferTimedOut( false );
		}
	}, [ installStartedAt, installStarterSlug, pluginSlug ] );

	// A transfer that never ends would otherwise keep every card busy.
	// The two conditions overlap from the response to the end of the transfer, so the timer
	// does not restart between them.
	const isTimingTransfer = isWaitingForTransfer || isSiteTransferring;
	useEffect( () => {
		if ( ! isTimingTransfer ) {
			return;
		}

		const timeout = setTimeout( () => {
			setTransferWaitStartedAt( null );
			setHasTransferTimedOut( true );
		}, TRANSFER_TIMEOUT_MS );

		return () => clearTimeout( timeout );
	}, [ isTimingTransfer ] );

	const { mutate, reset } = mutation;
	const isTransferring = !! transfer.data?.isTransferring;
	// Only a status read started after the error that shows no running transfer clears the error.
	// A failed read, or one that does not report the transfer as stuck, does not.
	useEffect( () => {
		if ( hasStalledError && ! isTransferring && transferStatusReadAt > stalledErrorAt ) {
			reset();
		}
	}, [ hasStalledError, isTransferring, transferStatusReadAt, stalledErrorAt, reset ] );

	// The timeout notice is out of date once a stuck transfer recovers.
	useEffect( () => {
		if ( ! isTransferStuck ) {
			return;
		}

		return () => setHasTransferTimedOut( false );
	}, [ isTransferStuck ] );

	const install = useCallback( () => {
		setHasTimedOut( false );
		setHasTransferFailed( false );
		reset();
		queryClient.setQueryData( getInstallStarterQueryKey( siteId ), pluginSlug );
		mutate();
	}, [ mutate, reset, queryClient, siteId, pluginSlug ] );

	const isOwnInstallRunning = mutation.isPending || isPolling || isWaitingForTransfer;
	// On a Simple site, the transfer status reads `transferring` only after the install request
	// ends. A second install sent before that would start a second move.
	const pendingInstallCount = useIsMutating( { mutationKey: getInstallMutationKey( siteId ) } );
	const isOtherInstallPending = isSimpleSite && pendingInstallCount > 0;
	// The other cards cannot install while one card moves the site to Atomic. Without a starter,
	// the page loaded during the move, and every card shows the spinner.
	const isBlockedByOtherCard =
		( isSiteTransferring || isOtherInstallPending || isTransferAwaited ) &&
		installStarterSlug !== null &&
		installStarterSlug !== pluginSlug &&
		! isOwnInstallRunning;

	let state: BundlePluginInstallState = 'not-installed';
	if ( isPluginInstalled || mutation.data?.status === 'installed' ) {
		state = 'installed';
	} else if ( isTransferStuck && ! plugins.isLoading ) {
		state = 'stuck';
	} else if ( isBlockedByOtherCard ) {
		state = 'blocked';
	} else if ( isOwnInstallRunning || isSiteTransferring ) {
		state = 'installing';
	} else if ( plugins.isLoading ) {
		state = 'loading';
	} else if ( hasPluginsRequestFailed ) {
		state = 'unknown';
	}

	return {
		state,
		install,
		error: mutation.error,
		hasTimedOut,
		hasTransferFailed,
		hasTransferTimedOut,
	};
}
