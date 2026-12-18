import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import { addQueryArgs } from '@wordpress/url';
import { logToLogstash } from 'calypso/lib/logstash';
import wpcom from 'calypso/lib/wp';
import { getSignupCompleteSiteID, getSignupCompleteSlug } from 'calypso/signup/storageUtils';
import { pollUntil, PollTimeoutError } from './poll-until';

const BUILD_WOW_SITE_SPEC_PATH = '/setup/ai-site-builder-spec/site-spec';

const BUILD_WOW_INTERVIEW_SITE_KEY = 'wpcom_build_wow_interview_site';

/**
 * Generation graphs a build may ask for. The server takes this as an enum and
 * rejects anything else with a 400, so an unrecognized value is dropped here
 * instead: a typo in the URL then means "whatever the deploy runs" rather than
 * a build request that fails outright.
 */
const BUILD_WOW_GRAPHS = [ 'blocks-first', 'dsl' ] as const;
export type BuildWowGraph = ( typeof BUILD_WOW_GRAPHS )[ number ];

export function getBuildWowGraph( queryParams: URLSearchParams ): BuildWowGraph | undefined {
	const requested = queryParams.get( 'graph' );

	return BUILD_WOW_GRAPHS.find( ( graph ) => graph === requested );
}

/**
 * Shows the site-spec widget's design picker in build-wow: after the user
 * confirms the brief, four designs of the top of the front page to pick from
 * before the build. The widget's site plan has its own picker.
 */
export const DESIGN_CANDIDATES_FLAG = 'site-spec/design-candidates';

/**
 * The design candidate the user picked in the site-spec widget: "1" to "4",
 * or undefined when there is none. The build continues that candidate.
 */
export function getDesignCandidate( value: unknown ): string | undefined {
	return typeof value === 'string' && /^[1-4]$/.test( value ) ? value : undefined;
}

/**
 * The live feed's switch in Calypso. While it is on, every build asks for the
 * feed and the generation screen follows the stream the server advertises.
 */
export const BUILD_WOW_STREAMING_FLAG = 'site-spec/build-wow-streaming';

export const PREVIEW_BUILD_FLAG = 'site-spec/preview-build';

type BuildWowAtomicState = {
	is_atomic?: boolean;
	is_transfer_active?: boolean;
	ready_for_editor?: boolean;
};

export type BuildWowResponse = {
	success?: boolean;
	blog_id?: number;
	site_editor_url?: string;
	atomic?: BuildWowAtomicState;
	remote_option_ready?: boolean;
	build?: {
		status?: string;
	};
};

export type PreviewBuildResponse = {
	blog_id?: number;
	site_slug?: string;
	state?: 'building' | 'failed' | string;
	reason_code?: string;
};

export function isPreviewBuildStarted(
	response: PreviewBuildResponse
): response is PreviewBuildResponse & { blog_id: number } {
	return Boolean( response.blog_id && response.blog_id > 0 && response.state !== 'failed' );
}

type SiteResponse = {
	is_wpcom_atomic?: boolean;
	options?: {
		is_wpcom_atomic?: boolean;
	};
};

type BigSkyPluginStatus = {
	remote_option_ready?: boolean;
};

export function getBuildWowSiteIdentifier( {
	siteSlug,
	siteId,
}: {
	siteSlug?: string | null;
	siteId?: string | number | null;
} ): string | null {
	if ( siteSlug ) {
		return siteSlug;
	}

	if ( siteId && String( siteId ) !== '0' ) {
		return String( siteId );
	}

	return null;
}

/**
 * Whether this browser brought the customer to the site-spec page for this site,
 * rather than a link somebody sent them. The page acts on its URL alone, so
 * without this check a link naming any site the customer manages would start
 * that site's transfer and build on load. The checkout and the post-checkout
 * chooser leave the signup-complete site in sessionStorage; the interview
 * leaves its own mark, so the widget's spec hand-off back to this page counts.
 */
export function isBuildWowRunForSite( {
	siteSlug,
	siteId,
}: {
	siteSlug?: string | null;
	siteId?: string | number | null;
} ): boolean {
	const siteIdentifier = getBuildWowSiteIdentifier( { siteSlug, siteId } );
	if ( ! siteIdentifier ) {
		return false;
	}

	if ( siteSlug && getSignupCompleteSlug() === siteSlug ) {
		return true;
	}
	if ( siteId && String( siteId ) !== '0' && getSignupCompleteSiteID() === String( siteId ) ) {
		return true;
	}

	try {
		return window.sessionStorage.getItem( BUILD_WOW_INTERVIEW_SITE_KEY ) === siteIdentifier;
	} catch {
		return false;
	}
}

export function rememberBuildWowInterview( siteIdentifier: string ): void {
	try {
		window.sessionStorage.setItem( BUILD_WOW_INTERVIEW_SITE_KEY, siteIdentifier );
	} catch {
		// Storage is a convenience; without it the customer is asked again after the hand-off.
	}
}

/**
 * The spec widget reads `prompt` off the page URL and sends it as the opening
 * message, so a prompt collected earlier rides along here.
 */
export function getBuildWowSiteSpecUrl( {
	siteSlug,
	siteId,
	ref,
	source,
	prompt,
	graph,
}: {
	siteSlug?: string | null;
	siteId?: string | number | null;
	ref?: string | null;
	source?: string | null;
	prompt?: string | null;
	graph?: BuildWowGraph;
} ): string {
	return addQueryArgs( BUILD_WOW_SITE_SPEC_PATH, {
		build_wow: '1',
		...( siteSlug ? { siteSlug } : {} ),
		...( siteId && String( siteId ) !== '0' ? { siteId } : {} ),
		...( ref ? { ref } : {} ),
		...( source ? { source } : {} ),
		...( prompt ? { prompt } : {} ),
		...( graph ? { graph } : {} ),
	} );
}

export function isBuildWowSiteEditorReady( response: BuildWowResponse ): boolean {
	return (
		response.atomic?.ready_for_editor === true ||
		( response.atomic?.is_atomic === true && response.remote_option_ready !== false )
	);
}

export async function requestBuildWowSite(
	siteIdentifier: string,
	specId?: string,
	graph?: BuildWowGraph,
	blueprintId?: string,
	designCandidate?: string
): Promise< BuildWowResponse > {
	// Like graph, only a call that queues a build carries the opt-in, and only
	// while the streaming flag is on. It only requests the live feed: the server
	// decides eligibility and pins the choice to the run, and the status
	// endpoint's `stream` block says whether this run actually streams.
	const streamEvents = Boolean( specId ) && config.isEnabled( BUILD_WOW_STREAMING_FLAG );

	return wpcom.req.post(
		{
			path: `/sites/${ siteIdentifier }/big-sky/build-wow`,
			apiNamespace: 'wpcom/v2',
		},
		{
			...( specId ? { spec_id: specId } : {} ),
			// Only sent on the call that carries a spec, which is the one that
			// queues a build: the server records the graph with that build, and a
			// call without a spec queues nothing to record it against.
			...( specId && graph ? { graph } : {} ),
			...( streamEvents ? { stream_events: true } : {} ),
			// The blueprint hybrid: the blueprint onboarding already put the site on Atomic, which
			// the server otherwise refuses as somebody's established site.
			...( blueprintId ? { blueprint_id: blueprintId } : {} ),
			// The design candidate the widget picked; the server builds it on the DSL graph.
			...( specId && designCandidate ? { design_candidate: Number( designCandidate ) } : {} ),
		}
	);
}

export async function requestPreviewBuild(
	specId: string,
	graph?: BuildWowGraph,
	designCandidate?: string
): Promise< PreviewBuildResponse > {
	const streamEvents = config.isEnabled( BUILD_WOW_STREAMING_FLAG );

	const params = {
		path: '/big-sky/preview-build',
		apiNamespace: 'wpcom/v2',
	};
	const body = {
		spec_id: specId,
		...( graph ? { graph } : {} ),
		...( streamEvents ? { stream_events: true } : {} ),
		...( designCandidate ? { design_candidate: Number( designCandidate ) } : {} ),
	};

	return wpcom.req.post( params, body );
}

export type StarterBuildResponse = {
	blog_id: number;
	site_slug: string;
	/** `copying`: send the request again with this `blog_id`. `building`: the build status has the rest. */
	state: 'copying' | 'building';
	retry_after_seconds: number | null;
};

/**
 * Copies a starter to a new site and queues the build that rewrites the copy from the answers.
 */
export async function requestStarterBuild( {
	starter,
	answers,
	prompt,
	siteId,
}: {
	starter: string;
	answers: Array< { title: string; answer: string } >;
	prompt: string;
	/** The copy that an earlier response named. Without it, a new site is made. */
	siteId: number | null;
} ): Promise< StarterBuildResponse > {
	return wpcom.req.post(
		{ path: '/big-sky/starter-build', apiNamespace: 'wpcom/v2' },
		{
			starter,
			answers,
			images: true,
			...( prompt ? { prompt } : {} ),
			...( siteId ? { blog_id: siteId } : {} ),
			...( config.isEnabled( BUILD_WOW_STREAMING_FLAG ) ? { stream_events: true } : {} ),
		}
	);
}

export type AnonymousStarterBuildResponse = StarterBuildResponse & {
	/** Where the visitor keeps the site: a checkout that claims it for their account. */
	claim_url: string;
};

/**
 * Copies a starter to a preview site for a visitor with no account and queues its build. The reply
 * sets the copy's claim cookie, which every later request about the copy sends back.
 */
export async function requestAnonymousStarterBuild( {
	starter,
	answers,
	prompt,
	siteId,
}: {
	starter: string;
	answers: Array< { title: string; answer: string } >;
	prompt: string;
	siteId: number | null;
} ): Promise< AnonymousStarterBuildResponse > {
	const anonId = getTracksAnonymousUserId();
	return wpcom.req.post(
		{
			path: '/wow-funnel/preview-sites/anonymous/starter-build',
			apiNamespace: 'wpcom/v2',
		},
		{
			starter,
			answers,
			...( prompt ? { prompt } : {} ),
			...( siteId ? { blog_id: siteId } : {} ),
			...( anonId ? { anon_id: anonId } : {} ),
			...( config.isEnabled( BUILD_WOW_STREAMING_FLAG ) ? { stream_events: true } : {} ),
		}
	);
}

export async function waitForBuildWowSiteEditorReady(
	siteIdentifier: string,
	{ totalTimeoutSeconds = 300, pollIntervalMs = 3000 } = {}
): Promise< void > {
	let lastIsAtomic: boolean | undefined;
	let lastRemoteOptionReady: boolean | undefined;
	let lastError: string | undefined;

	try {
		await pollUntil(
			async () => {
				lastError = undefined;
				try {
					const site = ( await wpcom.req.get(
						{
							path: `/sites/${ siteIdentifier }`,
							apiVersion: '1.1',
						},
						{
							fields: 'ID,URL,slug,is_wpcom_atomic,options',
							options: 'is_wpcom_atomic',
						}
					) ) as SiteResponse;
					lastIsAtomic = site?.is_wpcom_atomic || site?.options?.is_wpcom_atomic;

					if ( ! lastIsAtomic ) {
						return undefined;
					}

					const status = ( await wpcom.req.get( {
						path: `/sites/${ siteIdentifier }/big-sky-plugin`,
						apiVersion: '1.1',
					} ) ) as BigSkyPluginStatus;
					lastRemoteOptionReady = status.remote_option_ready;

					return status.remote_option_ready !== false ? true : undefined;
				} catch ( error ) {
					lastError = error instanceof Error ? error.message : String( error );
					return undefined;
				}
			},
			{
				maxAttempts: Math.ceil( ( totalTimeoutSeconds * 1000 ) / pollIntervalMs ),
				intervalMs: pollIntervalMs,
				initialDelayMs: pollIntervalMs,
			}
		);
	} catch ( error ) {
		if ( error instanceof PollTimeoutError ) {
			throw new Error(
				`Timed out waiting for build-wow site editor readiness. Last state: is_atomic=${ String(
					lastIsAtomic
				) }, remote_option_ready=${ String( lastRemoteOptionReady ) }, error=${
					lastError ?? 'none'
				}.`,
				{ cause: error }
			);
		}
		throw error;
	}
}

export function logBuildWowEvent(
	type: string,
	properties: Record< string, unknown > = {},
	blogId?: number
): void {
	void logToLogstash( {
		feature: 'calypso_client',
		message: 'Build with AI on WPCOM Atomic',
		severity: 'debug',
		...( blogId ? { blog_id: blogId } : {} ),
		properties: {
			type: `build_wow_${ type }`,
			...properties,
		},
	} ).catch( () => {} );
}
