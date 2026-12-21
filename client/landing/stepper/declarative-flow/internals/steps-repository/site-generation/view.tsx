import { BigSkyLogo, WordPressWordmark } from '@automattic/components';
import { Button, Icon, Notice } from '@wordpress/components';
import { useReducedMotion } from '@wordpress/compose';
import { check, wordpress } from '@wordpress/icons';
import { useTranslate } from 'i18n-calypso';
import { useEffect, useRef, useState } from 'react';
import { BuildVisualization } from './build-visualization';
import { BuildWowStreamCanvas } from './stream/build-canvas';
import type { BuildWowStreamView } from './stream/use-build-wow-stream';
import type { SiteGenerationState } from './use-site-generation';
import type { BuildWowGraph } from 'calypso/landing/stepper/utils/build-wow';
import type { CSSProperties } from 'react';

// The graph that the server reports for a build that rewrites a starter.
const STARTER_GRAPH = 'starter';

const WordPressMark = () => <Icon className="site-generation__wordpress-mark" icon={ wordpress } />;

const CheckmarkIcon = (
	<Icon aria-hidden="true" className="site-build-progress__check" icon={ check } size={ 14 } />
);

function ActiveIndicator() {
	return <span className="site-build-progress__activity" />;
}

// OKLCH hues the canvas can be tinted with. The first one matches the default
// blue accent, so it is only reachable once the canvas is already tinted.
const CANVAS_TINT_HUES = [ 272, 300, 340, 25, 150, 190, 230 ];
const DEFAULT_CANVAS_HUE = CANVAS_TINT_HUES[ 0 ];

// A tint holds, then drifts back to the default palette unless tapped again.
export const TINT_HOLD_MS = 2000;

type CanvasTint = {
	hue: number | null;
	// Whatever the reveal layer showed when the last tap landed, so the base
	// under the next circle matches the screen even mid-fade.
	baseColor: string | null;
	isFading: boolean;
	revealKey: number;
};

const UNTINTED: CanvasTint = { hue: null, baseColor: null, isFading: false, revealKey: 0 };

function useCanvasTint( shouldReduceMotion: boolean ) {
	const [ tint, setTint ] = useState< CanvasTint >( UNTINTED );
	const layerRef = useRef< HTMLSpanElement >( null );
	const holdTimeoutRef = useRef< number | undefined >( undefined );

	useEffect( () => () => window.clearTimeout( holdTimeoutRef.current ), [] );
	useEffect( () => {
		if ( shouldReduceMotion ) {
			window.clearTimeout( holdTimeoutRef.current );
			setTint( ( current ) =>
				current.hue === null ? current : { ...UNTINTED, revealKey: current.revealKey }
			);
		}
	}, [ shouldReduceMotion ] );

	const cycleTint = () => {
		if ( shouldReduceMotion ) {
			return;
		}
		const currentHue = tint.hue ?? DEFAULT_CANVAS_HUE;
		const candidates = CANVAS_TINT_HUES.filter( ( hue ) => hue !== currentHue );
		const baseColor = layerRef.current
			? window.getComputedStyle( layerRef.current ).backgroundColor
			: '';
		const revealKey = tint.revealKey + 1;

		window.clearTimeout( holdTimeoutRef.current );
		setTint( {
			hue: candidates[ Math.floor( Math.random() * candidates.length ) ],
			baseColor: baseColor || null,
			isFading: false,
			revealKey,
		} );
		holdTimeoutRef.current = window.setTimeout(
			() => setTint( ( current ) => ( { ...current, isFading: true } ) ),
			TINT_HOLD_MS
		);
	};

	const finishFade = () =>
		setTint( ( current ) =>
			current.isFading ? { ...UNTINTED, revealKey: current.revealKey } : current
		);

	return { ...tint, layerRef, cycleTint, finishFade };
}

function getElapsedDuration( startedAt: number, now: number ) {
	const totalSeconds = Math.max( 0, Math.floor( ( now - startedAt ) / 1000 ) );
	return {
		minutes: Math.floor( totalSeconds / 60 ),
		seconds: totalSeconds % 60,
	};
}

function ElapsedTime( { startedAt }: { startedAt: number } ) {
	const translate = useTranslate();
	const [ now, setNow ] = useState( Date.now() );

	useEffect( () => {
		setNow( Date.now() );
		const interval = window.setInterval( () => setNow( Date.now() ), 1000 );

		return () => window.clearInterval( interval );
	}, [ startedAt ] );

	const { minutes, seconds } = getElapsedDuration( startedAt, now );
	const elapsedTime =
		minutes > 0
			? translate( '%(minutes)dm %(seconds)ds', {
					args: { minutes, seconds },
					comment: 'Short elapsed duration. “m” means minutes and “s” means seconds.',
				} )
			: translate( '%(seconds)ds', {
					args: { seconds },
					comment: 'Short elapsed duration. “s” means seconds.',
				} );
	const elapsedTimeLabel = translate( 'Elapsed time: %(elapsedTime)s', {
		args: { elapsedTime: String( elapsedTime ) },
	} );

	return (
		<span
			aria-label={ String( elapsedTimeLabel ) }
			aria-live="off"
			className="site-build-progress__elapsed"
		>
			{ elapsedTime }
		</span>
	);
}

function WaitingCanvas( {
	graph,
	stream,
	streamRequested,
	hasDesign,
	imageBaseUrl,
	activityLabel,
	hostState,
	isComplete,
	onPreviewReady,
	onPreviewTap,
}: {
	graph?: BuildWowGraph;
	stream?: BuildWowStreamView | null;
	streamRequested: boolean;
	hasDesign: boolean;
	imageBaseUrl?: string;
	activityLabel?: string;
	hostState?: string;
	isComplete?: boolean;
	onPreviewReady?: ( ready: boolean ) => void;
	onPreviewTap: () => void;
} ) {
	const translate = useTranslate();
	const [ isHandedOff, setIsHandedOff ] = useState( false );
	const description =
		graph === 'dsl'
			? translate(
					'This can take up to 4 minutes. No worries, you’ll receive an email when the site is ready.'
				)
			: translate(
					'This usually takes a few minutes. No worries, you’ll receive an email when the site is ready.'
				);

	const isLive = streamRequested || Boolean( stream );
	const showsPlaceholder = ! isLive || ( ! hasDesign && ! isHandedOff );

	return (
		<>
			{ showsPlaceholder && (
				<div className="site-generation__waiting">
					<BuildVisualization onTap={ onPreviewTap } />
					<div className="site-generation__waiting-copy">
						<h1 className="site-generation__waiting-title">
							{ translate( 'All good things are worth the wait' ) }
						</h1>
						<p className="site-generation__waiting-description">{ description }</p>
					</div>
				</div>
			) }
			{ isLive && (
				<div
					className={
						showsPlaceholder
							? 'site-generation__live-standby'
							: 'site-generation__waiting site-generation__waiting--live'
					}
				>
					<BuildWowStreamCanvas
						activityLabel={ activityLabel }
						hasDesign={ hasDesign }
						hostState={ hostState }
						isComplete={ isComplete }
						onHandOff={ setIsHandedOff }
						onPreviewReady={ onPreviewReady }
						imageBaseUrl={ imageBaseUrl }
						reassurance={ String(
							translate( 'You’ll receive an email when your site is ready.' )
						) }
						stream={ stream ?? null }
					/>
				</div>
			) }
		</>
	);
}

function ErrorCanvas( { state, onReload }: { state: SiteGenerationState; onReload: () => void } ) {
	const translate = useTranslate();
	const failureReason = state.failureReason ?? 'missing-parameters';

	let title = translate( 'We couldn’t check your site' );
	let description = translate( 'The site is missing from this page.' );
	let actionLabel = translate( 'Reload' );

	if ( failureReason === 'editor-unavailable' || failureReason === 'home-unavailable' ) {
		title =
			failureReason === 'home-unavailable'
				? translate( 'Your site is ready, but we couldn’t open the homepage' )
				: translate( 'Your site is ready, but we couldn’t open the editor' );
		description = translate( 'Reload this page to try again.' );
	}

	if ( failureReason === 'timed-out' || failureReason === 'build-failed' ) {
		title = translate( 'This is taking longer than expected' );
		description = translate( 'Your brief is saved.' );
		actionLabel = translate( 'Check again' );
	}

	// A server-failed build renders the server's copy verbatim; the timed-out
	// copy above stays as the fallback when the ui block omitted it.
	if ( failureReason === 'build-failed' ) {
		title = state.failureLabel ?? title;
		description = state.failureDetail ?? description;
	}

	const action = state.retryBuild
		? { label: translate( 'Start again' ), onClick: state.retryBuild }
		: { label: actionLabel, onClick: onReload };

	return (
		<div aria-live="polite" className="site-generation__outcome" role="status">
			<div className="site-generation__outcome-icon" aria-hidden="true">
				<WordPressMark />
			</div>
			<h1 className="site-generation__outcome-title">{ title }</h1>
			<p className="site-generation__outcome-description">{ description }</p>
			<div className="site-generation__outcome-actions">
				<Button
					disabled={ state.isRetryingBuild }
					isBusy={ state.isRetryingBuild }
					onClick={ action.onClick }
					variant="primary"
				>
					{ action.label }
				</Button>
			</div>
		</div>
	);
}

function BuildProgress( { state }: { state: SiteGenerationState } ) {
	const translate = useTranslate();
	const hasFailed = state.status === 'failed';
	const steps = state.steps;
	// Every step is rendered up front, so the list itself never changes text as
	// progress advances. This carries the announcement instead.
	const activeStep = steps.find( ( step ) => step.status === 'active' );

	return (
		<div className="site-build-progress">
			<div className="site-build-progress__header">
				<span className="site-build-progress__title" id="site-generation-progress-title">
					{ translate( 'Follow my progress:' ) }
				</span>
			</div>
			<p className="site-build-progress__announcement" role="status">
				{ ! hasFailed && activeStep?.label }
			</p>
			<ul aria-labelledby="site-generation-progress-title" className="site-build-progress__list">
				{ steps.map( ( item, index ) => {
					const nextStepStatus = steps[ index + 1 ]?.status;
					const nextStepIsReached = nextStepStatus === 'done' || nextStepStatus === 'active';
					return (
						<li
							aria-current={ item.status === 'active' ? 'step' : undefined }
							className={ `site-build-progress__item site-build-progress__item--${ item.status }` }
							data-last={ index === steps.length - 1 }
							data-next-reached={ nextStepIsReached }
							key={ item.id }
						>
							<div
								aria-hidden="true"
								className={ `site-build-progress__indicator site-build-progress__indicator--${ item.status }` }
							>
								{ item.status === 'done' && CheckmarkIcon }
								{ item.status === 'active' && ! hasFailed && <ActiveIndicator /> }
							</div>
							<span className="site-build-progress__text">
								<span
									className={ `site-build-progress__label${
										item.status === 'active' && ! hasFailed ? ' site-build-progress__text-wave' : ''
									}` }
								>
									{ item.label }
								</span>
							</span>
							{ item.status === 'active' && ! hasFailed && item.startedAt !== undefined && (
								<ElapsedTime startedAt={ item.startedAt } />
							) }
						</li>
					);
				} ) }
			</ul>
			{ hasFailed && (
				<Notice className="site-generation__sidebar-notice" isDismissible={ false } status="info">
					<div className="site-generation__sidebar-notice-content">
						<strong>{ translate( 'Your brief is saved' ) }</strong>
						<span className="site-generation__sidebar-notice-detail">
							{ translate( 'You can safely check its status again.' ) }
						</span>
					</div>
				</Notice>
			) }
		</div>
	);
}

export function SiteGenerationView( {
	state,
	graph,
	stream,
	streamRequested = false,
	siteSlug,
	onReload,
	onPreviewReady,
}: {
	state: SiteGenerationState;
	graph?: BuildWowGraph;
	stream?: BuildWowStreamView | null;
	streamRequested?: boolean;
	siteSlug?: string | null;
	onReload: () => void;
	onPreviewReady?: ( ready: boolean ) => void;
} ) {
	const translate = useTranslate();
	const shouldReduceMotion = useReducedMotion();
	const { hue, baseColor, isFading, revealKey, layerRef, cycleTint, finishFade } =
		useCanvasTint( shouldReduceMotion );
	const tintStyle = {
		'--site-generation-hue': hue ?? undefined,
		'--site-generation-canvas-base': baseColor ?? undefined,
	} as CSSProperties;
	const activeStepLabel = state.steps.find( ( step ) => step.status === 'active' )?.label;
	let imageBaseUrl: string | undefined;
	if ( siteSlug && ! /[/?#@]/.test( siteSlug ) ) {
		try {
			const siteUrl = new URL( `https://${ siteSlug }` );
			if ( siteUrl.hostname === siteSlug.toLowerCase() ) {
				imageBaseUrl = siteUrl.origin;
			}
		} catch {
			// The live canvas can still show image status when the site has no valid host.
		}
	}

	const completionMessage = state.isOpeningEditor
		? translate( 'Your site is ready. Opening your editor…' )
		: translate( 'Your site is ready.' );

	return (
		<main className="site-generation" data-generation-view={ state.status }>
			<section
				aria-label={ translate( 'Site generation' ) }
				className="site-generation__editor"
				data-tint-fading={ isFading }
				data-tinted={ hue !== null && ! isFading }
				style={ tintStyle }
			>
				{ hue !== null && (
					<span
						aria-hidden="true"
						className="site-generation__tint"
						key={ revealKey }
						onTransitionCancel={ finishFade }
						onTransitionEnd={ ( event ) => {
							if (
								event.currentTarget === event.target &&
								event.propertyName === 'background-color'
							) {
								finishFade();
							}
						} }
						ref={ layerRef }
					/>
				) }
				<div aria-label="WordPress.com" className="site-generation__brand" role="img">
					<WordPressWordmark className="site-generation__brand-logo" color="currentColor" />
				</div>
				<div className="site-generation__canvas">
					{ state.status === 'failed' ? (
						<ErrorCanvas state={ state } onReload={ onReload } />
					) : (
						<WaitingCanvas
							activityLabel={ activeStepLabel }
							hostState={ state.hostState }
							isComplete={ state.isComplete }
							onPreviewReady={ onPreviewReady }
							graph={ graph }
							hasDesign={ ( state.streamInfo ?? stream?.info )?.graph !== STARTER_GRAPH }
							imageBaseUrl={ imageBaseUrl }
							onPreviewTap={ cycleTint }
							stream={ state.status === 'working' ? stream : null }
							streamRequested={ streamRequested }
						/>
					) }
				</div>
			</section>
			<aside
				aria-label={ translate( 'Site generation progress' ) }
				className="site-generation__sidebar"
			>
				<div className="site-generation__sidebar-header">
					<span aria-hidden="true" className="site-generation__assistant-icon">
						<BigSkyLogo.CentralLogo fill="currentColor" heartless size={ 48 } />
					</span>
				</div>
				<div className="site-generation__conversation">
					<p className="site-generation__conversation-message">
						{ state.isComplete
							? completionMessage
							: translate(
									'Hello! I’m the WordPress Agent, and I’m building your site right now.'
								) }
					</p>
					<BuildProgress state={ state } />
				</div>
			</aside>
		</main>
	);
}
