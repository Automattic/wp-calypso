import { Onboard } from '@automattic/data-stores';
import {
	SITE_MIGRATION_FLOW,
	STATIC_SITE_IMPORT_FLOW,
	STATIC_SITE_IMPORT_PREVIEW_FLOW,
} from '@automattic/onboarding';
import { useDispatch } from '@wordpress/data';
import { useEffect } from 'react';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { useFlowState } from 'calypso/landing/stepper/declarative-flow/internals/state-manager/store';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { useFlowLocale } from 'calypso/landing/stepper/hooks/use-flow-locale';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { ONBOARD_STORE } from 'calypso/landing/stepper/stores';
import { goToCheckout } from 'calypso/landing/stepper/utils/checkout';
import { stepWithRequiredLogin } from 'calypso/landing/stepper/utils/step-with-required-login';
import { addQueryArgs, addSchemeIfMissing } from 'calypso/lib/url';
import { withLocale } from '../../helpers/with-locale';
import { canUseStaticSiteImport } from '../static-site-import-flow/helpers';
import type {
	FlowV2,
	NavigateV2,
	SubmitHandler,
} from 'calypso/landing/stepper/declarative-flow/internals/types';
import type { ImporterPlatform } from 'calypso/lib/importer/types';

const STEPS_LIST = [
	STEPS.SITE_MIGRATION_IDENTIFY,
	STEPS.STATIC_SITE_IMPORT_PROGRESS,
	STEPS.UNIFIED_PLANS,
	STEPS.ERROR,
];

/** A source as the progress step names it, so the same site typed two ways still matches. */
const normalizeSource = ( source = '' ) =>
	source.trim() ? addSchemeIfMissing( source.trim(), 'https' ).replace( /\/+$/, '' ) : '';

/** Set on the progress step's URL once the customer skipped plans while the move runs. */
const SKIPPED_PLANS_ARG = 'skippedPlans';

/** Set on the plans step's URL once the move finished, with or without the preview's share link. */
const MOVE_FINISHED_ARG = 'moveFinished';

/** A source named on the flow's URL. */
const getSource = ( query: URLSearchParams ) => query.get( 'from' )?.trim() || '';

/** The source to import: the one named on the flow's URL, or the one stored for this session. */
function useSource() {
	const { get } = useFlowState< typeof initialize >();
	const identified = get( STEPS.SITE_MIGRATION_IDENTIFY.slug );
	const query = useQuery();
	const urlSource = getSource( query );
	if ( urlSource ) {
		return {
			from: urlSource,
			platform: ( query.get( 'platform' ) || 'unknown' ) as ImporterPlatform,
		};
	}
	return {
		from: identified?.from || '',
		platform: ( identified?.platform || 'unknown' ) as ImporterPlatform,
	};
}

function initialize() {
	// A source on the URL skips identification.
	const first = getSource( new URLSearchParams( window.location.search ) )
		? STEPS.STATIC_SITE_IMPORT_PROGRESS
		: STEPS.SITE_MIGRATION_IDENTIFY;
	return [ first, ...STEPS_LIST.filter( ( step ) => step !== first ) ].map( ( step ) =>
		stepWithRequiredLogin( step )
	) as typeof STEPS_LIST;
}

const staticSiteImportPreview: FlowV2< typeof initialize > = {
	name: STATIC_SITE_IMPORT_PREVIEW_FLOW,
	isSignupFlow: true,
	__experimentalUseSessions: true,
	__experimentalUseBuiltinAuth: true,
	initialize,
	useStepsProps() {
		const { get } = useFlowState< typeof initialize >();
		const { from } = useSource();
		const query = useQuery();
		const started = get( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug );
		return {
			[ STEPS.SITE_MIGRATION_IDENTIFY.slug ]: {
				renderV2: true,
			},
			// The default grid, without Free: the move needs a paid plan.
			[ STEPS.UNIFIED_PLANS.slug ]: {
				isInSignup: true,
				intent: 'plans-default-wpcom',
				hideFreePlan: true,
				// Skipping opens the preview the site was copied onto.
				skippable: true,
			},
			[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ]: {
				from,
				// Going back to this step picks up the move it started, rather than copying the site again.
				startedImport:
					started?.action === 'started' &&
					normalizeSource( started.sourceUrl ) === normalizeSource( from )
						? started
						: undefined,
				offersDashboard: query.has( SKIPPED_PLANS_ARG ) || undefined,
			},
		};
	},
	useSideEffect() {
		const { setIntent, resetOnboardStore } = useDispatch( ONBOARD_STORE );
		const { set } = useFlowState< typeof initialize >();
		const query = useQuery();
		const urlSource = getSource( query );
		const urlPlatform = query.get( 'platform' ) || undefined;

		useEffect( () => {
			resetOnboardStore();
			setIntent( Onboard.SiteIntent.SiteMigration );
		}, [ resetOnboardStore, setIntent ] );

		// A source on the URL is stored like an identified one, so it outlasts the URL.
		useEffect( () => {
			if ( urlSource ) {
				set( STEPS.SITE_MIGRATION_IDENTIFY.slug, {
					action: 'continue',
					from: urlSource,
					platform: urlPlatform,
				} );
			}
			// eslint-disable-next-line react-hooks/exhaustive-deps -- `set` changes on every render.
		}, [ urlSource, urlPlatform ] );
	},

	useStepNavigation( currentStep, navigate: NavigateV2< typeof STEPS_LIST > ) {
		const locale = useFlowLocale();
		const { get, set, sessionId } = useFlowState< typeof initialize >();
		const { from, platform } = useSource();
		const query = useQuery();

		const exitFlow = ( to: string ) =>
			window.location.replace( addQueryArgs( { ref: STATIC_SITE_IMPORT_PREVIEW_FLOW }, to ) );

		const siteMigrationUrl = ( slug: string, args: Record< string, string | undefined > ) =>
			addQueryArgs( args, withLocale( `/setup/${ SITE_MIGRATION_FLOW }/${ slug }`, locale ) );

		const plansUrl = ( args: Record< string, string > = {} ) =>
			addQueryArgs(
				args,
				withLocale(
					`/setup/${ STATIC_SITE_IMPORT_PREVIEW_FLOW }/${ STEPS.UNIFIED_PLANS.slug }`,
					locale
				)
			);

		/** A site's Overview, which shows the session's move. */
		const overviewUrl = ( site: string, importSessionId: string ) =>
			`${ dashboardLink( `/sites/${ site }` ) }?${ new URLSearchParams( {
				importSessionId,
				from,
				platform,
			} ) }`;

		const startedMove = () => {
			const started = get( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug );
			return started?.action === 'started' && started.previewSiteSlug ? started : undefined;
		};

		const goToPreviewOverview = ( started = startedMove() ) => {
			if ( ! started?.previewSiteSlug ) {
				return navigate( STEPS.ERROR.slug );
			}
			return exitFlow( overviewUrl( started.previewSiteSlug, started.importSessionId ) );
		};

		/** The preview's homepage through its share link, which gets past Coming Soon, or else its Overview. */
		const openPreview = ( previewUrl?: string | null ) => {
			if ( previewUrl && /^https:\/\//i.test( previewUrl ) ) {
				return window.location.replace( previewUrl );
			}
			return goToPreviewOverview();
		};

		const goToWordPressMigration = ( source: string, host?: string, isWpcom?: boolean ) =>
			exitFlow(
				siteMigrationUrl( STEPS.SITE_MIGRATION_CHECK.slug, {
					from: source,
					platform: 'wordpress',
					host: host || undefined,
					isWpcom: isWpcom ? 'true' : undefined,
				} )
			);

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;

			switch ( slug ) {
				case STEPS.SITE_MIGRATION_IDENTIFY.slug: {
					const {
						action,
						from: source = '',
						platform: identifiedPlatform,
						host,
						isWpcom,
						staticSiteImportable,
					} = providedDependencies ?? { action: 'skip_platform_identification' };

					if ( action === 'continue' && identifiedPlatform === 'wordpress' && source ) {
						return goToWordPressMigration( source, host, isWpcom );
					}

					if (
						action === 'continue' &&
						staticSiteImportable &&
						canUseStaticSiteImport( identifiedPlatform as ImporterPlatform, source )
					) {
						set( STEPS.SITE_MIGRATION_IDENTIFY.slug, providedDependencies );
						return navigate( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug );
					}

					// Parked, unhealthy and unrecognized sources take the regular migration paths.
					return exitFlow(
						siteMigrationUrl( STEPS.SITE_MIGRATION_IDENTIFY.slug, { from: source || undefined } )
					);
				}

				case STEPS.UNIFIED_PLANS.slug: {
					if ( providedDependencies?.action === 'skip_plan' ) {
						// The preview already holds the copied site.
						if ( query.has( MOVE_FINISHED_ARG ) || query.get( 'previewUrl' ) ) {
							return openPreview( query.get( 'previewUrl' ) );
						}
						// While the move runs, skipping goes back to watching it, with a way on to the dashboard.
						if ( startedMove() ) {
							return navigate(
								`${ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug }?${ SKIPPED_PLANS_ARG }=1`
							);
						}
						return goToPreviewOverview();
					}
					const planCartItem = providedDependencies?.cartItems?.[ 0 ];
					if ( ! planCartItem?.product_slug ) {
						return navigate( STEPS.ERROR.slug, { errorReason: 'no_plan_selected' } );
					}
					// The plan is for the preview, which already holds the copied site.
					const started = startedMove();
					if ( ! started?.previewSiteSlug ) {
						return navigate( STEPS.ERROR.slug );
					}
					return goToCheckout( {
						flowName: STATIC_SITE_IMPORT_PREVIEW_FLOW,
						stepName: STEPS.UNIFIED_PLANS.slug,
						siteSlug: started.previewSiteSlug,
						plan: planCartItem.product_slug,
						destination: overviewUrl( started.previewSiteSlug, started.importSessionId ),
						// The session keeps the started move, which plans needs to skip or buy again.
						cancelDestination: plansUrl( sessionId ? { sessionId } : {} ),
					} );
				}

				case STEPS.STATIC_SITE_IMPORT_PROGRESS.slug: {
					switch ( providedDependencies.action ) {
						// The step goes on showing the move, which the flow keeps for going back to it.
						case 'started':
							return set( STEPS.STATIC_SITE_IMPORT_PROGRESS.slug, providedDependencies );
						case 'migrate':
							return goToWordPressMigration( from );
						case 'unavailable':
							return navigate( STEPS.ERROR.slug );
						// The server won't build a preview, so the customer can still move the site by
						// buying a plan for it first.
						case 'preview_failed':
							return exitFlow(
								addQueryArgs(
									{ from, platform },
									withLocale(
										`/setup/${ STATIC_SITE_IMPORT_FLOW }/${ STEPS.UNIFIED_PLANS.slug }`,
										locale
									)
								)
							);
						// The copied site is on the preview, so the customer picks a plan to keep it, unless
						// they already skipped plans.
						case 'finished':
							if ( query.has( SKIPPED_PLANS_ARG ) ) {
								return openPreview( providedDependencies.previewUrl );
							}
							return navigate(
								`${ STEPS.UNIFIED_PLANS.slug }?${ new URLSearchParams( {
									[ MOVE_FINISHED_ARG ]: '1',
									...( providedDependencies.previewUrl && {
										previewUrl: providedDependencies.previewUrl,
									} ),
								} ) }`
							);
						// The move goes on without the page, and plans is for the preview it's copying onto.
						case 'continue':
							return navigate( STEPS.UNIFIED_PLANS.slug );
						case 'dashboard':
							return goToPreviewOverview();
					}
					// The preview's Overview shows how a move ended, and what can be done next.
					return goToPreviewOverview();
				}
			}
		};

		return { submit };
	},
};

export default staticSiteImportPreview;
