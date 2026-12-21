import wpcom from 'calypso/lib/wp';
import { fetchSiteEndpoint, reportSafely, startPolling } from './poller';
import { parseStreamInfo } from './stream/types';
import type { BuildWowStreamInfo } from './stream/types';

// The build-wow status endpoint is the single source of truth for the waiting
// screen: GET /wpcom/v2/sites/{id}/big-sky/build-wow/status. Alongside the
// machine fields (build_status: delivering → activating → verifying → live,
// or failed:<error_code>; build_phase) it returns a server-computed `ui`
// block — headline state, localized copy, and the sidebar checklist — that
// this client renders verbatim instead of interpreting pipeline internals.
// See big_sky_build_wow_status_ui() in big-sky.php (wpcom).
const BUILD_WOW_LIVE_STATUS = 'live';
const BUILD_WOW_FAILED_STATUS_PREFIX = 'failed:';

function isBuildWowFailedStatus( status: string ): boolean {
	return status.startsWith( BUILD_WOW_FAILED_STATUS_PREFIX );
}

export type BuildWowUiStep = {
	id?: string;
	label?: string;
	state?: 'pending' | 'active' | 'done' | string;
};

export type BuildWowUi = {
	state?: 'queued' | 'generating' | 'finishing' | 'ready' | 'failed' | string;
	label?: string;
	detail?: string;
	progress?: number;
	is_terminal?: boolean;
	can_retry?: boolean;
	steps?: BuildWowUiStep[];
};

export type BuildWowStatusResponse = {
	build_status?: string;
	build_phase?: string;
	// Where a finished build lands. Once the build is live this names the
	// generated front page on the edit canvas; before that it is the bare
	// easy-mode URL.
	site_editor_url?: string;
	preview_url?: string;
	/** Only a completed starter build opens the site's homepage. */
	starter_home_url?: string;
	/** Only for a visitor without an account: where they keep the finished site. */
	claim_url?: string;
	ui?: BuildWowUi;
	// Present only for a run that opted into the live feed and is eligible.
	stream?: unknown;
};

export type FetchStatus = (
	siteIdentifier: string,
	signal: AbortSignal
) => Promise< BuildWowStatusResponse >;

const fetchBuildWowStatus: FetchStatus = async ( siteIdentifier, signal ) =>
	( await fetchSiteEndpoint< BuildWowStatusResponse >(
		siteIdentifier,
		'build-wow/status',
		signal
	) ) ?? {};

/**
 * The status of a build on a preview held for a visitor without an account. The preview's claim
 * cookie, set when the build started, is what lets this browser read it.
 */
export const fetchAnonymousBuildWowStatus: FetchStatus = async ( siteIdentifier, signal ) =>
	( ( await wpcom.req.post(
		{
			path: `/wow-funnel/preview-sites/anonymous/${ encodeURIComponent( siteIdentifier ) }/build-status`,
			apiNamespace: 'wpcom/v2',
			signal,
		},
		{}
	) ) as BuildWowStatusResponse | null ) ?? {};

export function pollForBuildWowStatus( {
	siteIdentifier,
	onReady,
	onFailed,
	onUpdate,
	onStream,
	onRequestError,
	pollIntervalMs,
	requestTimeoutMs,
	fetchStatus = fetchBuildWowStatus,
}: {
	siteIdentifier: string;
	onReady: ( response: BuildWowStatusResponse ) => void;
	onFailed: ( status: string, ui?: BuildWowUi ) => void;
	onUpdate?: ( ui: BuildWowUi ) => void;
	onStream?: ( stream: BuildWowStreamInfo | null ) => void;
	onRequestError?: ( reason: string ) => void;
	pollIntervalMs?: number;
	requestTimeoutMs?: number;
	fetchStatus?: FetchStatus;
} ): () => void {
	return startPolling< BuildWowStatusResponse >( {
		fetch: ( signal ) => fetchStatus( siteIdentifier, signal ),
		onRequestError,
		pollIntervalMs,
		requestTimeoutMs,
		onResponse: ( response ) => {
			const ui = response.ui;
			if ( ui ) {
				reportSafely( () => onUpdate?.( ui ) );
			}
			reportSafely( () => onStream?.( parseStreamInfo( response.stream ) ) );

			// Terminal handling prefers the server's ui verdict; the raw
			// build_status fallback keeps this working against a backend that
			// does not send the ui block yet.
			const status = typeof response.build_status === 'string' ? response.build_status : undefined;
			if ( ui?.state === 'ready' || status === BUILD_WOW_LIVE_STATUS ) {
				onReady( response );
				return 'stop';
			}
			if ( ui?.state === 'failed' || ( status && isBuildWowFailedStatus( status ) ) ) {
				onFailed( status ?? 'failed:unknown', ui );
				return 'stop';
			}
		},
	} );
}
