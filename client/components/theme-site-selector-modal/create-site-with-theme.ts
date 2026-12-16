import { waitForWowFunnelHandoff } from 'calypso/landing/stepper/utils/wow-funnel';
import { createWowFunnelSite } from 'calypso/landing/stepper/utils/wow-funnel-site';
import wpcom from 'calypso/lib/wp';

const PREVIEW_FUNNEL = 'preview';
const HANDOFF_WAIT_MS = 120000;

/**
 * Whether a theme can start a new site of its own: a free WordPress.com theme, which the preview
 * funnel switches the new site to.
 * @param stylesheet The theme's stylesheet, e.g. `pub/assembler`.
 * @param themeTier  The theme's tier slug.
 * @returns Whether to offer it.
 */
export function canCreateSiteWithTheme( stylesheet?: string, themeTier?: string ): boolean {
	return /^pub\/[a-z0-9-]+$/.test( stylesheet ?? '' ) && 'free' === themeTier;
}

const wait = ( ms: number ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );

/**
 * The request's answer, or a rejection once it has taken longer than `ms`.
 * @param request The request.
 * @param ms      How long to give it.
 * @returns The answer.
 */
function withTimeout< T >( request: Promise< T >, ms: number ): Promise< T > {
	let timer: ReturnType< typeof setTimeout > | undefined;
	return Promise.race( [
		request,
		new Promise< never >( ( resolve, reject ) => {
			timer = setTimeout( () => reject( new Error( 'Timed out' ) ), ms );
		} ),
	] ).finally( () => clearTimeout( timer ) );
}

/**
 * Waits for the theme to be the site's active theme: WordPress.com switches a new preview to it a
 * few seconds after the site is ready. Out of time or out of luck, it returns anyway: the person is
 * better off on their new site than waiting on a spinner.
 * @param siteSlug   The new site.
 * @param stylesheet The theme it was asked for.
 * @param options    How often and how many times to look.
 * @param options.intervalMs  Milliseconds between looks.
 * @param options.maxAttempts Looks before giving up.
 * @param options.requestTimeoutMs How long one look may take: a stalled one counts as "not yet".
 * @param options.deadlineMs  How long the whole wait may take, stalled looks included.
 * @returns Whether the theme is active.
 */
export async function waitForActiveTheme(
	siteSlug: string,
	stylesheet: string,
	{
		intervalMs = 2000,
		maxAttempts = 30,
		requestTimeoutMs = 10000,
		deadlineMs = 60000,
	}: {
		intervalMs?: number;
		maxAttempts?: number;
		requestTimeoutMs?: number;
		deadlineMs?: number;
	} = {}
): Promise< boolean > {
	const themeId = stylesheet.split( '/' )[ 1 ];
	const endsAt = Date.now() + deadlineMs;
	for ( let attempt = 0; attempt < maxAttempts && Date.now() < endsAt; attempt++ ) {
		try {
			const active = ( await withTimeout(
				wpcom.req.get( `/sites/${ siteSlug }/themes/mine`, { apiVersion: '1.1' } ),
				Math.min( requestTimeoutMs, endsAt - Date.now() )
			) ) as { id?: string };
			if ( active?.id === themeId ) {
				return true;
			}
		} catch {
			// Not answering yet counts as "not yet".
		}
		await wait( Math.max( 0, Math.min( intervalMs, endsAt - Date.now() ) ) );
	}
	return false;
}

type SampleContentStatus = 'queued' | 'importing' | 'imported' | 'failed' | 'skipped';

const SAMPLE_CONTENT_DONE: SampleContentStatus[] = [ 'imported', 'failed', 'skipped' ];

/**
 * Waits, up to a minute, for the theme's sample content (its demo site's posts, pages and images) to be imported
 * onto the new site, which WordPress.com queues once the theme is active, reading the preview's
 * `sample_content` from GET wow-funnel/pending.
 *
 * Without a `sample_content`, no import is coming: it stops looking after `graceAttempts`, which
 * covers the moment between the theme switch and the import being queued. Out of time, it returns
 * anyway, as waitForActiveTheme() does.
 * @param siteId  The new site.
 * @param options How often and how many times to look.
 * @param options.intervalMs       Milliseconds between looks.
 * @param options.maxAttempts      Looks before giving up.
 * @param options.graceAttempts    Looks without a `sample_content` before deciding none is coming.
 * @param options.requestTimeoutMs How long one look may take: a stalled one counts as "not yet".
 * @param options.deadlineMs       How long the whole wait may take, stalled looks included.
 * @returns How the import ended, or undefined when none came or it ran out of time.
 */
export async function waitForSampleContent(
	siteId: number,
	{
		intervalMs = 2000,
		maxAttempts = 30,
		graceAttempts = 2,
		requestTimeoutMs = 10000,
		deadlineMs = 60000,
	}: {
		intervalMs?: number;
		maxAttempts?: number;
		graceAttempts?: number;
		requestTimeoutMs?: number;
		deadlineMs?: number;
	} = {}
): Promise< SampleContentStatus | undefined > {
	const endsAt = Date.now() + deadlineMs;
	let looksWithoutImport = 0;
	// Once an import has shown up, it's coming: a look that misses it doesn't end the wait.
	let hasSeenImport = false;
	for ( let attempt = 0; attempt < maxAttempts && Date.now() < endsAt; attempt++ ) {
		try {
			const pending = ( await withTimeout(
				wpcom.req.get( { path: '/wow-funnel/pending', apiNamespace: 'wpcom/v2' } ),
				Math.min( requestTimeoutMs, endsAt - Date.now() )
			) ) as {
				preview_sites?: Array< {
					blog_id?: number | string;
					sample_content?: { status?: SampleContentStatus };
				} >;
			};
			const status = pending?.preview_sites?.find(
				( preview ) => Number( preview.blog_id ) === siteId
			)?.sample_content?.status;
			if ( status && SAMPLE_CONTENT_DONE.includes( status ) ) {
				return status;
			}
			if ( status ) {
				hasSeenImport = true;
			} else if ( ! hasSeenImport && ++looksWithoutImport >= graceAttempts ) {
				return undefined;
			}
		} catch {
			// Not answering yet counts as "not yet".
		}
		await wait( Math.max( 0, Math.min( intervalMs, endsAt - Date.now() ) ) );
	}
	return undefined;
}

/**
 * Creates a new site on the person's account with the theme: a preview site, claimed ready-built
 * from the fleet and switched to the theme, with the theme's sample content. Resolves once it's
 * ready to open.
 * @param stylesheet The theme's stylesheet, e.g. `pub/assembler`.
 * @param options    Options.
 * @param options.handoffWaitMs  How long to wait for the hand-off before opening the site anyway.
 * @param options.styleVariation The slug of the style variation picked on the theme sheet, e.g.
 *                               `dawn`: the new site gets it too. `default` is the theme's own look.
 * @param options.onApplyingTheme Called when the site is handed off for theme setup.
 * @returns The new site.
 */
export async function createSiteWithTheme(
	stylesheet: string,
	{
		handoffWaitMs = HANDOFF_WAIT_MS,
		styleVariation,
		onApplyingTheme,
	}: { handoffWaitMs?: number; styleVariation?: string; onApplyingTheme?: () => void } = {}
): Promise< { siteId: number; siteSlug: string } > {
	const site = await createWowFunnelSite( {
		funnelSlug: PREVIEW_FUNNEL,
		funnelArgs: {
			source: 'blank',
			themes: [ stylesheet ],
			...( styleVariation && styleVariation !== 'default'
				? { style_variation: styleVariation }
				: {} ),
		},
		fromWfm: true,
		// The theme is the point: no AI launchpad over it.
		aiLaunchpadEnabled: false,
	} );

	const stopHandoffWait = new AbortController();
	try {
		// The preview funnel hands the site over at the claim, so this is usually immediate. The
		// outer timeout also ends a wait stuck on a request that never answers.
		await withTimeout(
			waitForWowFunnelHandoff( site.siteSlug, {
				totalTimeoutSeconds: handoffWaitMs / 1000,
				pollIntervalMs: 2000,
				initialDelayMs: 0,
				signal: stopHandoffWait.signal,
			} ),
			handoffWaitMs
		);
	} catch {
		// Out of time: open the site anyway, as above.
	} finally {
		stopHandoffWait.abort();
	}
	onApplyingTheme?.();
	// Then the theme's sample content, so they open the site they saw rather than an empty one.
	if ( await waitForActiveTheme( site.siteSlug, stylesheet ) ) {
		await waitForSampleContent( site.siteId );
	}

	return site;
}

/**
 * Why /sites/new refused, as a message to show: the server's own, which names the limit hit, or a
 * generic one.
 * @param error What createSiteWithTheme() threw.
 * @returns The server's message, if it sent one.
 */
export function getCreateSiteWithThemeErrorMessage( error: unknown ): string | undefined {
	const { message } = ( error ?? {} ) as { message?: unknown };
	return typeof message === 'string' && message && ! /^Failed to create/.test( message )
		? message
		: undefined;
}
