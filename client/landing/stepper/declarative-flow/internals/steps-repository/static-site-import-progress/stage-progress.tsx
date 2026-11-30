import { formatNumber } from '@automattic/number-formatters';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, published } from '@wordpress/icons';
import clsx from 'clsx';
import { useRef } from 'react';
import {
	RollingLine,
	formatDuration,
	getBuildDetail,
	getCopyActivity,
	getCopyCount,
	getCurrentStep,
	getDeliveryActivity,
	getFindActivity,
	getOverallProgress,
	useHighWater,
} from 'calypso/dashboard/sites/static-site-import/moving-card';
import type { StaticSiteImportPreviewSummary, StaticSiteImportSession } from '@automattic/api-core';
import type { StaticSiteImport } from 'calypso/dashboard/sites/static-site-import/use-static-site-import';

import './stage-progress.scss';

/** Where each stage starts on `getOverallProgress`'s scale of 100, and where the last one ends. */
const STAGE_BOUNDS = [ 0, 10, 48, 88, 100 ];

function getStageFraction( index: number, current: number, overall: number ) {
	if ( index !== current ) {
		return index < current ? 1 : 0;
	}
	const start = STAGE_BOUNDS[ index ];
	const fraction = ( overall - start ) / ( STAGE_BOUNDS[ index + 1 ] - start );
	return Math.min( Math.max( fraction, 0 ), 1 );
}

/** How long the build took, which the server doesn't report, when this page saw it start and end. */
function useBuildSeconds( session: StaticSiteImportSession | undefined, current: number ) {
	const startedAt = useRef< number | undefined >( undefined );
	const seconds = useRef< number | undefined >( undefined );
	if ( current === 2 && session?.progress?.phase_started_at ) {
		startedAt.current = session.progress.phase_started_at;
	}
	if ( current > 2 && startedAt.current && seconds.current === undefined ) {
		seconds.current = Date.now() / 1000 - startedAt.current;
	}
	return seconds.current;
}

/** The move's stages for signup: a bar that fills stage by stage, over what each stage did. */
export function StaticSiteImportStageProgress( {
	siteImport,
}: {
	/** Absent until the move has started, when every stage is still to come. */
	siteImport?: StaticSiteImport | null;
} ) {
	const session = siteImport?.session;
	const progress = session?.progress;
	const isFinished = siteImport?.status === 'finished';
	const current = isFinished ? STAGE_BOUNDS.length - 1 : getCurrentStep( session );
	const overall = useHighWater( isFinished ? 100 : getOverallProgress( session ) );
	const buildSeconds = useBuildSeconds( session, current );

	const summary = ( Array.isArray( session?.preview_summary ) ? {} : session?.preview_summary ) as
		StaticSiteImportPreviewSummary | undefined;
	const pagesTotal = progress?.pages_total;
	const pagesFound = pagesTotal || progress?.source?.pages_found;
	const pagesCopied = progress?.pages_captured || pagesTotal;
	const pagesBuilt = summary?.pages || pagesTotal;

	const stages = [
		{
			label: __( 'Finding your pages' ),
			activity: getFindActivity( progress ),
			done: pagesFound
				? sprintf(
						/* translators: %s: formatted number of pages found on the site being copied. */
						_n( '%s page found', '%s pages found', pagesFound ),
						formatNumber( pagesFound )
					)
				: '',
			seconds: progress?.step_seconds?.inspecting,
		},
		{
			label: __( 'Copying your pages' ),
			activity:
				pagesTotal && ! progress?.capture_stage
					? getCopyCount( progress?.pages_captured ?? 0, pagesTotal )
					: getCopyActivity( progress ),
			done: pagesCopied
				? sprintf(
						/* translators: %s: formatted number of pages copied from the site being copied. */
						_n( '%s page copied', '%s pages copied', pagesCopied ),
						formatNumber( pagesCopied )
					)
				: '',
			seconds: progress?.step_seconds?.capturing,
		},
		{
			label: __( 'Building your site' ),
			activity: getBuildDetail( progress ),
			done: pagesBuilt
				? sprintf(
						/* translators: %s: formatted number of pages built on the new site. */
						_n( '%s page built', '%s pages built', pagesBuilt ),
						formatNumber( pagesBuilt )
					)
				: '',
			seconds: buildSeconds,
		},
		{
			label: __( 'Preparing your preview' ),
			activity: getDeliveryActivity( progress?.delivery ) || __( 'Last checks' ),
			done: __( 'Ready' ),
			seconds: undefined,
		},
	];

	return (
		<div className="static-site-import-stage-progress">
			<div
				className="static-site-import-stage-progress__bar"
				role="progressbar"
				aria-label={ __( 'Copy progress' ) }
				aria-valuemin={ 0 }
				aria-valuemax={ 100 }
				aria-valuenow={ Math.round( overall ) }
			>
				{ stages.map( ( stage, index ) => (
					<span key={ stage.label } className="static-site-import-stage-progress__segment">
						<span
							className="static-site-import-stage-progress__fill"
							style={ { inlineSize: `${ getStageFraction( index, current, overall ) * 100 }%` } }
						/>
					</span>
				) ) }
			</div>
			<ol className="static-site-import-stage-progress__stages">
				{ stages.map( ( stage, index ) => {
					const isDone = index < current;
					const isCurrent = index === current;
					const took = stage.seconds ? formatDuration( stage.seconds ) : '';
					const done =
						stage.done && took
							? sprintf(
									/* translators: %1$s: what a finished stage did, e.g. "12 pages copied". %2$s: how long it took, e.g. "48s". */
									__( '%1$s · %2$s' ),
									stage.done,
									took
								)
							: stage.done || took;
					return (
						<li
							key={ stage.label }
							className={ clsx( 'static-site-import-stage-progress__stage', {
								'is-done': isDone,
								'is-current': isCurrent,
							} ) }
							aria-current={ isCurrent ? 'step' : undefined }
						>
							<span className="static-site-import-stage-progress__label">{ stage.label }</span>
							<span className="static-site-import-stage-progress__detail">
								{ isDone && (
									<>
										<Icon icon={ published } size={ 20 } />
										<span>{ done }</span>
									</>
								) }
								{ isCurrent && <RollingLine text={ stage.activity } /> }
							</span>
						</li>
					);
				} ) }
			</ol>
		</div>
	);
}
