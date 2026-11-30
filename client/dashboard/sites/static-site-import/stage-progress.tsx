import {
	formatStaticSiteImportDuration,
	getStaticSiteImportBuildActivity,
	getStaticSiteImportCopyActivity,
	getStaticSiteImportCopyCount,
	getStaticSiteImportDeliveryActivity,
	getStaticSiteImportFindActivity,
	getStaticSiteImportStep,
	getStaticSiteImportStepProgress,
} from '@automattic/api-core';
import { formatNumber } from '@automattic/number-formatters';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Icon, published } from '@wordpress/icons';
import clsx from 'clsx';
import { useRef } from 'react';
import type { StaticSiteImport } from './use-static-site-import';
import type { StaticSiteImportPreviewSummary, StaticSiteImportSession } from '@automattic/api-core';

import './stage-progress.scss';

const STAGE_COUNT = 4;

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

/** The move's stages: a bar that fills stage by stage, over what each stage did. */
export function StaticSiteImportStageProgress( {
	siteImport,
	isPreview,
	layout = 'rows',
}: {
	/** Absent until the move has started, when every stage is still to come. */
	siteImport?: StaticSiteImport | null;
	/** The copy goes onto a preview site, rather than the site the customer is moving to. */
	isPreview: boolean;
	/** Columns put each stage under its part of the bar, where there's room for them. */
	layout?: 'rows' | 'columns';
} ) {
	const session = siteImport?.session;
	const progress = session?.progress;
	const isFinished = siteImport?.status === 'finished';
	// How many stages are done, with the fraction of the one under way. It never goes back down, so
	// a step the server reports out of order can't rewind the bar.
	const position = useRef( 0 );
	position.current = Math.max(
		position.current,
		isFinished
			? STAGE_COUNT
			: getStaticSiteImportStep( session ) + getStaticSiteImportStepProgress( session )
	);
	const current = isFinished ? STAGE_COUNT : getStaticSiteImportStep( session );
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
			activity: getStaticSiteImportFindActivity( progress ),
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
					? getStaticSiteImportCopyCount( progress?.pages_captured ?? 0, pagesTotal )
					: getStaticSiteImportCopyActivity( progress ),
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
			activity: getStaticSiteImportBuildActivity( progress ),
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
			label: isPreview ? __( 'Preparing your preview' ) : __( 'Moving it onto your site' ),
			activity: getStaticSiteImportDeliveryActivity( progress?.delivery ) || __( 'Last checks' ),
			done: __( 'Ready' ),
			seconds: undefined,
		},
	];

	return (
		<div className={ clsx( 'static-site-import-stage-progress', `is-${ layout }` ) }>
			<div
				className="static-site-import-stage-progress__bar"
				role="progressbar"
				aria-label={ __( 'Copy progress' ) }
				aria-valuemin={ 0 }
				aria-valuemax={ 100 }
				aria-valuenow={ Math.round( ( position.current / STAGE_COUNT ) * 100 ) }
			>
				{ stages.map( ( stage, index ) => (
					<span key={ stage.label } className="static-site-import-stage-progress__segment">
						<span
							className="static-site-import-stage-progress__fill"
							style={ {
								inlineSize: `${ Math.min( Math.max( position.current - index, 0 ), 1 ) * 100 }%`,
							} }
						/>
					</span>
				) ) }
			</div>
			<ol className="static-site-import-stage-progress__stages">
				{ stages.map( ( stage, index ) => {
					const isDone = index < current;
					const isCurrent = index === current;
					const took = stage.seconds ? formatStaticSiteImportDuration( stage.seconds ) : '';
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
								{ isCurrent && <span role="status">{ stage.activity }</span> }
							</span>
						</li>
					);
				} ) }
			</ol>
		</div>
	);
}
