import { fetchSiteAutomatedTransfersEligibility } from '@automattic/api-core';
import { useDispatch, useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';
import { useSearchParams } from 'react-router-dom';
import { parseTransferCreatedAt } from 'calypso/components/transfer-wait/transfer-created-at';
import { SITE_STORE } from 'calypso/landing/stepper/stores';
import { useDispatch as useReduxDispatch } from 'calypso/state';
import { requestSite } from 'calypso/state/sites/actions';
import { fetchSiteFeatures } from 'calypso/state/sites/features/actions';
import { initiateThemeTransfer } from 'calypso/state/themes/actions';
import {
	createRevertedTransferWatcher,
	getTransferFailureMessage,
	isForwardTransferStatus,
	transferStates,
} from '../utils/atomic-transfer-outcome';
import { useSiteData } from './use-site-data';
import type { AutomatedTransferEligibility } from '@automattic/api-core';
import type { SiteDetails } from '@automattic/data-stores';

const wait = ( ms: number ) => new Promise( ( res ) => setTimeout( res, ms ) );

// The transfer itself is bounded below (300s); these bound the shorter phases that run after it.
const POST_TRANSFER_TIMEOUT_MS = 1000 * 180;
const MAX_FEATURE_FETCH_FAILURES = 5;

const TRANSFER_TIMEOUT_MS = 1000 * 300;
const POLL_MS = 3000;

// A caller that handles the deadline itself keeps the wait alive past it: the transfer is still
// running server-side and usually lands, so polling slows down and only this far later cap ends it.
const TRANSFER_GRACE_TIMEOUT_MS = 1000 * 60 * 15;
const GRACE_POLL_MS = 10000;

// The cap is measured from the transfer, so a wait that starts on an already-doomed transfer would
// otherwise fail on its first poll. This floor buys a few polls: long enough to read the screen and
// for a completion seconds away to land, short enough that reloading cannot keep postponing the cap.
const MIN_OBSERVATION_MS = 30000;

export const PLAN_NOT_ELIGIBLE_ERROR = 'plan_not_eligible';

// The code's name is historical: it means any plan without Atomic, not only below Business.
export const hasPlanHold = ( { errors }: AutomatedTransferEligibility ) =>
	errors.some( ( { code } ) => code === 'no_business_plan' );

export interface FailureInfo {
	type: string;
	code: number | string;
	error: string;
	// The wait carried on afterwards, so this is a slow transfer being reported, not a dead one.
	recoverable?: boolean;
}

interface UseWaitForAtomicProps {
	handleTransferFailure?: ( failureInfo: FailureInfo ) => void;
	siteId?: number;
}

export const useWaitForAtomic = ( {
	handleTransferFailure,
	siteId: providedSiteId,
}: UseWaitForAtomicProps ) => {
	const [ searchParams ] = useSearchParams();
	const reduxDispatch = useReduxDispatch();

	const { siteId: hookSiteId } = useSiteData();
	// Use provided siteId if available, otherwise fall back to hookSiteId
	const siteId = providedSiteId || hookSiteId;

	const { requestLatestAtomicTransfer } = useDispatch( SITE_STORE );
	const { getSiteLatestAtomicTransfer, getSiteLatestAtomicTransferError } = useSelect(
		( select ) => select( SITE_STORE ),
		[]
	);

	// A transfer this wait could still be about: in flight, and young enough that it cannot be the
	// stale latest transfer the endpoint hands back for a site that transferred long ago.
	const hasTransferAlreadyInFlight = async () => {
		await requestLatestAtomicTransfer( siteId );
		const transfer = getSiteLatestAtomicTransfer( siteId );

		if ( ! isForwardTransferStatus( transfer?.status ) || ! transfer?.created_at ) {
			return false;
		}

		const createdAt = parseTransferCreatedAt( transfer.created_at );
		return ! Number.isNaN( createdAt ) && Date.now() - createdAt < TRANSFER_GRACE_TIMEOUT_MS;
	};

	const isPlanNotEligible = async () => {
		try {
			return hasPlanHold( await fetchSiteAutomatedTransfersEligibility( siteId ) );
		} catch {
			// The server checks again when the transfer starts, so a failed lookup should not block it.
			return false;
		}
	};

	// The transfer request's own refusal does not say why, and nothing downstream reports it.
	const requireEligiblePlan = async () => {
		if ( await isPlanNotEligible() ) {
			throw Object.assign(
				new Error( __( 'Your current plan does not include hosting features.' ) ),
				{ code: PLAN_NOT_ELIGIBLE_ERROR }
			);
		}
	};

	// Anyone can put the context in a link, so it asks for a transfer but never authorizes one:
	// starting a new transfer for it needs the customer to confirm first. Our own entry points start
	// the transfer from the customer's click and link here without the context, so they skip this.
	const needsTransferConfirmation = async () =>
		!! searchParams.get( 'initiate_transfer_context' ) && ! ( await hasTransferAlreadyInFlight() );

	const waitForInitiateTransfer = async ( plugin?: string | null ) => {
		const initiateTransferContext = searchParams.get( 'initiate_transfer_context' );
		if ( ! initiateTransferContext && ! plugin ) {
			return;
		}

		// A reload arrives here with the context still in the URL and a transfer already running;
		// starting a second one abandons the first. A plugin has to ride along with a transfer of
		// its own, so that case always initiates.
		if ( ! plugin && ( await hasTransferAlreadyInFlight() ) ) {
			return;
		}

		// A plugin transfer follows a purchase that may not have reached the site yet, so it is not
		// checked.
		if ( ! plugin ) {
			await requireEligiblePlan();
		}

		await reduxDispatch(
			initiateThemeTransfer(
				siteId,
				null,
				plugin || '',
				searchParams.get( 'initiate_transfer_geo_affinity' ) || '',
				initiateTransferContext || 'onboarding'
			)
		);
	};

	const waitForTransfer = async ( {
		onTransferStatusChange,
		onDeadlineExceeded,
	}: {
		// The transfer's own `created_at` comes along so callers can time the wait from when the
		// transfer actually began rather than from when this UI mounted.
		onTransferStatusChange?: ( status: string | null, createdAt?: string ) => void;
		// Passing this turns the deadline from an ending into a signal: the caller is telling the
		// customer the transfer is running long, and this wait keeps watching it instead of failing.
		onDeadlineExceeded?: () => void;
	} = {} ) => {
		const startTime = new Date().getTime();
		const isRevertOfThisTransfer = createRevertedTransferWatcher();
		let isPastDeadline = false;
		// Both clocks belong to the transfer, not to this component, so a reload does not restart a
		// wait that is already minutes old. Only a transfer still in flight anchors them, and only
		// for a caller that recovers, so an old in-flight transfer cannot hard-fail another caller.
		// A stuck old forward transfer remains indistinguishable until a different transfer id appears.
		let deadlineAnchor = startTime;
		let deadlineAnchorTransferId: number | undefined;

		while ( true ) {
			await wait( isPastDeadline ? GRACE_POLL_MS : POLL_MS );
			await requestLatestAtomicTransfer( siteId );
			const transfer = getSiteLatestAtomicTransfer( siteId );
			const transferStatus = transfer?.status ?? null;
			onTransferStatusChange?.( transferStatus, transfer?.created_at );
			if (
				onDeadlineExceeded &&
				isForwardTransferStatus( transferStatus ) &&
				transfer?.created_at &&
				transfer.atomic_transfer_id !== undefined &&
				transfer.atomic_transfer_id !== deadlineAnchorTransferId
			) {
				const createdAt = parseTransferCreatedAt( transfer.created_at );
				if ( ! Number.isNaN( createdAt ) ) {
					deadlineAnchor = Math.min( createdAt, startTime );
					deadlineAnchorTransferId = transfer.atomic_transfer_id;
				}
			}

			const transferError = getSiteLatestAtomicTransferError( siteId );
			const isTransferringStatusFailed = transferError && transferError?.status >= 500;

			if ( isTransferringStatusFailed || transferStatus === transferStates.ERROR ) {
				handleTransferFailure?.( {
					type: 'transfer',
					error: transferError?.message || '',
					code: transferError?.code || '',
				} );
				throw new Error( getTransferFailureMessage( 'error' ) );
			}

			if ( isRevertOfThisTransfer( transfer ) ) {
				handleTransferFailure?.( {
					type: 'transfer_reverted',
					error: `transfer reverted (status: ${ transferStatus })`,
					code: 'transfer_reverted',
				} );
				throw new Error( getTransferFailureMessage( 'reverted' ) );
			}

			// Checked before the clocks below: fresh server state saying the transfer landed beats a
			// client deadline that happened to pass on the same poll.
			if ( transferStatus === transferStates.COMPLETED ) {
				break;
			}

			if ( ! isPastDeadline && deadlineAnchor + TRANSFER_TIMEOUT_MS < new Date().getTime() ) {
				isPastDeadline = true;
				// Same event at the same point, so the existing signal stays comparable; `recoverable`
				// is what separates a slow transfer from one this wait gave up on.
				handleTransferFailure?.( {
					type: 'transfer_timeout',
					error: 'transfer took too long',
					code: 'transfer_timeout',
					recoverable: !! onDeadlineExceeded,
				} );

				if ( ! onDeadlineExceeded ) {
					throw new Error( getTransferFailureMessage( 'timeout' ) );
				}

				onDeadlineExceeded();
			}

			const maxGraceFinishTime = onDeadlineExceeded
				? Math.max( deadlineAnchor + TRANSFER_GRACE_TIMEOUT_MS, startTime + MIN_OBSERVATION_MS )
				: deadlineAnchor + TRANSFER_TIMEOUT_MS;

			if ( maxGraceFinishTime < new Date().getTime() ) {
				handleTransferFailure?.( {
					type: 'transfer_grace_timeout',
					error: 'transfer never finished, even past the deadline',
					code: 'transfer_grace_timeout',
				} );
				throw new Error( getTransferFailureMessage( 'timeout' ) );
			}
		}
	};

	const waitForFeature = async () => {
		const feature = searchParams.get( 'feature' );
		if ( ! feature ) {
			return;
		}

		const maxFinishTime = new Date().getTime() + POST_TRANSFER_TIMEOUT_MS;
		let consecutiveFetchFailures = 0;

		while ( true ) {
			const siteFeatures = await reduxDispatch< Promise< { active: string[] } > >(
				fetchSiteFeatures( siteId )
			);
			if ( siteFeatures?.active?.indexOf?.( feature ) >= 0 ) {
				break;
			}

			// fetchSiteFeatures swallows request errors and resolves undefined, so a run of them
			// means the endpoint is failing, not that the feature is still activating.
			consecutiveFetchFailures = siteFeatures ? 0 : consecutiveFetchFailures + 1;
			if ( consecutiveFetchFailures >= MAX_FEATURE_FETCH_FAILURES ) {
				handleTransferFailure?.( {
					type: 'feature_fetch',
					error: `fetching site features kept failing while waiting for ${ feature }`,
					code: 'feature_fetch_failed',
				} );
				throw new Error( getTransferFailureMessage( 'error' ) );
			}

			if ( maxFinishTime < new Date().getTime() ) {
				handleTransferFailure?.( {
					type: 'feature_timeout',
					error: `feature ${ feature } did not activate in time`,
					code: 'feature_timeout',
				} );
				throw new Error( getTransferFailureMessage( 'timeout' ) );
			}

			await wait( 1000 );
		}
	};

	const waitForLatestSiteData = async () => {
		const maxFinishTime = new Date().getTime() + POST_TRANSFER_TIMEOUT_MS;

		while ( true ) {
			const requestedSite = await reduxDispatch< SiteDetails >( requestSite( siteId ) );
			if (
				requestedSite?.options?.is_wpcom_atomic &&
				requestedSite?.capabilities?.manage_options
			) {
				return requestedSite;
			}

			if ( maxFinishTime < new Date().getTime() ) {
				handleTransferFailure?.( {
					type: 'site_data_timeout',
					error: 'site data did not reflect the transfer in time',
					code: 'site_data_timeout',
				} );
				throw new Error( getTransferFailureMessage( 'timeout' ) );
			}

			await wait( 1000 );
		}
	};

	return {
		needsTransferConfirmation,
		requireEligiblePlan,
		waitForInitiateTransfer,
		waitForTransfer,
		waitForFeature,
		waitForLatestSiteData,
	};
};
