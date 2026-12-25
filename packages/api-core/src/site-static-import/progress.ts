import { formatNumber } from '@automattic/number-formatters';
import { __, sprintf } from '@wordpress/i18n';
import type {
	StaticSiteImportDelivery,
	StaticSiteImportProgress,
	StaticSiteImportSession,
} from './types';

/**
 * The checklist item the move is on, from what the server reports: the runner finds the source's
 * pages, copies them, builds the WordPress site from the copy, and wpcom then delivers it here.
 */
export function getStaticSiteImportStep( session?: StaticSiteImportSession ) {
	const progress = session?.progress;
	switch ( session?.state ) {
		case 'capturing':
			return progress?.pages_total && ! progress.finding_pages ? 1 : 0;
		case 'building':
			return 2;
		case 'preview_ready':
		case 'queued':
		case 'finished':
			return 3;
		default:
			return 0;
	}
}

export const formatStaticSiteImportCount = ( current: number, total: number ) =>
	sprintf(
		/* translators: %1$s: formatted number of pages done so far, %2$s: formatted number of pages in all. */
		__( '%1$s of %2$s' ),
		formatNumber( current ),
		formatNumber( total )
	);

export const getStaticSiteImportCopyCount = ( captured: number, total: number ) =>
	captured === 0
		? __( 'Working on the first page' )
		: formatStaticSiteImportCount( captured, total );

export function formatStaticSiteImportDuration( seconds: number ) {
	const whole = Math.max( 0, Math.floor( seconds ) );
	if ( whole < 60 ) {
		return sprintf(
			/* translators: %s: a number of seconds, e.g. "42s". */
			__( '%ss' ),
			formatNumber( whole )
		);
	}
	return sprintf(
		/* translators: %1$s: minutes, %2$s: seconds with a leading zero, e.g. "3m 05s". */
		__( '%1$sm %2$ss' ),
		formatNumber( Math.floor( whole / 60 ) ),
		String( whole % 60 ).padStart( 2, '0' )
	);
}

/** A page path as the reader would type it, e.g. `/café/` rather than `/caf%C3%A9/`. */
export function decodeStaticSiteImportPath( path: string ) {
	try {
		return decodeURIComponent( path );
	} catch {
		return path;
	}
}

/** The host of an address, with or without its scheme, e.g. `example.com`, or '' if it isn't one. */
export const getStaticSiteImportHost = ( url = '' ) => {
	try {
		const withScheme = /^https?:\/\//i.test( url ) ? url : `https://${ url }`;
		return new URL( withScheme ).hostname.replace( /^www\./, '' );
	} catch {
		return '';
	}
};

/**
 * What the build is doing, from the importer's own step. Steps that work page by page also say how
 * many pages are done. Servers that don't report the step show no detail.
 */
export function getStaticSiteImportBuildActivity( progress?: StaticSiteImportProgress ) {
	if ( progress?.phase === 'exporting' ) {
		return __( 'Packaging your site' );
	}
	const building = progress?.building;
	if ( ! building ) {
		return progress?.phase === 'building' ? __( 'Setting up WordPress' ) : '';
	}
	const hasCount = building.total > 0;
	const isFirst = building.current === 0;
	switch ( building.stage ) {
		case 'freezing':
		case 'prepare_shared':
		case 'preparing_shared':
			return __( 'Preparing your styles and layout' );
		case 'prepare_pages':
		case 'preparing_pages':
			if ( ! hasCount ) {
				return __( 'Preparing your pages' );
			}
			return isFirst
				? __( 'Preparing your pages · Working on the first page' )
				: sprintf(
						/* translators: %s: progress such as "3 of 12". */
						__( 'Preparing your pages · %s' ),
						formatStaticSiteImportCount( building.current, building.total )
					);
		case 'compile_pages':
		case 'compiling_pages':
			if ( ! hasCount ) {
				return __( 'Turning your pages into blocks' );
			}
			return isFirst
				? __( 'Turning your pages into blocks · Working on the first block' )
				: sprintf(
						/* translators: %s: progress such as "3 of 12". */
						__( 'Turning your pages into blocks · %s' ),
						formatStaticSiteImportCount( building.current, building.total )
					);
		case 'compose':
		case 'composed':
		case 'canonical_plan':
			return __( 'Putting your theme together' );
		case 'prepare_lifecycle':
		case 'dependencies_prepared':
		case 'materialize':
		case 'materialization_claimed':
		case 'completed':
			return __( 'Creating your pages and theme' );
		default:
			return '';
	}
}

/** What capture is doing right now: the page it saved last, or the stage that ends it. */
export function getStaticSiteImportCopyActivity( progress?: StaticSiteImportProgress ) {
	switch ( progress?.capture_stage ) {
		case 'media':
			return __( 'Saving your images' );
		case 'finalizing':
			return __( 'Saving your pages' );
	}
	const page = progress?.current_page;
	if ( ! page ) {
		return '';
	}
	return page === '/'
		? __( 'Copied your home page' )
		: sprintf(
				/* translators: %s: the path of a page on the site being moved, e.g. /about-us/. */
				__( 'Copied %s' ),
				decodeStaticSiteImportPath( page )
			);
}

export function getStaticSiteImportFindActivity( progress?: StaticSiteImportProgress ) {
	if ( progress?.finding_pages ) {
		return __( 'Following the links between your pages' );
	}
	return progress?.phase === 'inspecting' ? __( 'Looking at how your site is built' ) : '';
}

/** What the restore onto the site is doing, in the reader's words. */
export function getStaticSiteImportDeliveryActivity( delivery?: StaticSiteImportDelivery ) {
	switch ( delivery?.stage ) {
		case 'preparing':
			return __( 'Getting your site ready to move' );
		case 'convert_to_atomic':
			return __( 'Setting up your site’s hosting' );
		case 'download_archive':
			return __( 'Sending your site to its new home' );
		case 'unpack_file':
			return __( 'Unpacking your site' );
		case 'preprocess':
			return __( 'Preparing your files' );
		case 'process_files':
			return __( 'Copying your files' );
		case 'recreate_database':
		case 'postprocess_database':
			return __( 'Setting up your content' );
		case 'verify_site_integrity':
			return __( 'Checking everything works' );
		case 'clean_up':
			return __( 'Finishing up' );
		default:
			return '';
	}
}

/**
 * How far the whole move is, out of 100. Copying and building are weighted by the pages they've
 * done, and delivery by its steps.
 */
export function getStaticSiteImportOverallProgress( session?: StaticSiteImportSession ) {
	const progress = session?.progress;
	const fraction = ( current = 0, total = 0 ) => ( total > 0 ? Math.min( current / total, 1 ) : 0 );
	switch ( getStaticSiteImportStep( session ) ) {
		case 0:
			return progress?.finding_pages ? 6 : 2;
		case 1:
			if ( progress?.capture_stage === 'finalizing' ) {
				return 46;
			}
			if ( progress?.capture_stage === 'media' ) {
				return 43;
			}
			return 10 + 30 * fraction( progress?.pages_captured, progress?.pages_total );
		case 2: {
			if ( progress?.phase === 'exporting' ) {
				return 86;
			}
			const building = progress?.building;
			const pages = fraction( building?.current, building?.total );
			switch ( building?.stage ) {
				case undefined:
					return 48;
				case 'freezing':
				case 'prepare_shared':
				case 'preparing_shared':
					return 52;
				case 'prepare_pages':
				case 'preparing_pages':
					return 54 + 6 * pages;
				case 'compile_pages':
				case 'compiling_pages':
					return 60 + 16 * pages;
				case 'compose':
				case 'composed':
				case 'canonical_plan':
					return 78;
				default:
					return 82;
			}
		}
		default: {
			const delivery = progress?.delivery;
			if ( ! delivery?.total_steps ) {
				return 88;
			}
			// Within copying files, the files themselves fill the step.
			const files =
				delivery.stage === 'process_files'
					? fraction( delivery.files?.done, delivery.files?.total )
					: 0;
			return 88 + 11 * fraction( delivery.step - 1 + files, delivery.total_steps );
		}
	}
}

/** Where each step starts on `getStaticSiteImportOverallProgress`'s scale, and where the last ends. */
const STEP_BOUNDS = [ 0, 10, 48, 88, 100 ];

/** How far the move is through the step it's on, from 0 to 1. */
export function getStaticSiteImportStepProgress( session?: StaticSiteImportSession ) {
	const start = STEP_BOUNDS[ getStaticSiteImportStep( session ) ];
	const end = STEP_BOUNDS[ getStaticSiteImportStep( session ) + 1 ];
	const fraction = ( getStaticSiteImportOverallProgress( session ) - start ) / ( end - start );
	return Math.min( Math.max( fraction, 0 ), 1 );
}
