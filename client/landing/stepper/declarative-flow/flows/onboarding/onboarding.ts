import { fetchDomain } from '@automattic/api-core';
import { isEnabled } from '@automattic/calypso-config';
import {
	isDomainMapping,
	isDomainMoveInternal,
	isDomainTransfer,
	PLAN_ECOMMERCE,
	PLAN_FREE,
} from '@automattic/calypso-products';
import { browserLocation } from '@automattic/calypso-url';
import { OnboardActions, OnboardSelect, StepperInternalSelect } from '@automattic/data-stores';
import { getLanguageSlugs } from '@automattic/i18n-utils';
import {
	clearStepPersistedState,
	ONBOARDING_FLOW,
	SITE_MIGRATION_FLOW,
	SITE_SETUP_FLOW,
} from '@automattic/onboarding';
import { MinimalRequestCartProduct } from '@automattic/shopping-cart';
import { resolveSelect, useDispatch, useSelect } from '@wordpress/data';
import { addQueryArgs, getQueryArgs } from '@wordpress/url';
import { translate } from 'i18n-calypso';
import { useEffect, useMemo } from 'react';
import { matchPath } from 'react-router';
import { clearSessionStorageQuery } from 'calypso/components/domains/wpcom-domain-search/use-query-handler';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import {
	SITE_SELECTED_REF,
	STEPPER_TRACKS_EVENT_SIGNUP_START,
	WOO_HOSTING_SOLUTIONS_REF,
} from 'calypso/landing/stepper/constants';
import { getLaunchpadDestination, getSiteSetupDestination } from 'calypso/lib/ai-launchpad';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { addSurvicate } from 'calypso/lib/analytics/survicate';
import { loadExperimentAssignment } from 'calypso/lib/explat';
import { pathToUrl } from 'calypso/lib/url';
import {
	persistSignupDestination,
	setSignupCompleteFlowName,
	setSignupCompleteSlug,
	clearSignupCompleteSlug,
	clearSignupCompleteFlowName,
	clearSignupDestinationCookie,
	clearSignupCompleteSiteID,
} from 'calypso/signup/storageUtils';
import { useSelector, useDispatch as useReduxDispatch } from 'calypso/state';
import { getCurrentUser, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import getCurrentLocaleSlug from 'calypso/state/selectors/get-current-locale-slug';
import { setSelectedSiteId } from 'calypso/state/ui/actions';
import { State } from '../../../../../../packages/data-stores/src/plans/reducer';
import { isPlanProductFree } from '../../../../../../packages/data-stores/src/plans/selectors';
import { useFlowLocale } from '../../../hooks/use-flow-locale';
import { useQuery } from '../../../hooks/use-query';
import { ONBOARD_STORE, SITE_STORE, STEPPER_INTERNAL_STORE } from '../../../stores';
import {
	BLUEPRINT_BUILD_DEST_SIMPLE,
	getBlueprintArchiveSiteSpecUrl,
	getSpecMetaFromQuery,
	getStandaloneBlueprintArchiveSlug,
	getStandaloneBlueprintSimpleSlug,
	isBlueprintCustomThemeBuild,
	ZOOM_BLUEPRINT_SLUG,
} from '../../../utils/blueprint-archive-import';
import {
	getBuildWowSiteIdentifier,
	getBuildWowSiteSpecUrl,
	logBuildWowEvent,
	requestBuildWowSite,
	type BuildWowGraph,
} from '../../../utils/build-wow';
import { goToCheckout } from '../../../utils/checkout';
import {
	isExampleRunsEnabled,
	isValidExampleKey,
	parsePositiveSiteId,
} from '../../../utils/example-run-entry';
import { getCurrentQueryParams } from '../../../utils/get-current-query-params';
import { isPlaygroundStoreRun, isPlaygroundStoreVisit } from '../../../utils/playground-woo-intent';
import {
	getPreselectedPlan,
	getPreselectedStorageAddOn,
	isPreselectedFreePlan,
	shouldSkipPlansStep,
} from '../../../utils/preselected-plan';
import { stepsWithRequiredLogin } from '../../../utils/steps-with-required-login';
import {
	clearWowFunnelSite,
	getRememberedWowFunnelSite,
	getWowFunnelArgs,
	getWowFunnelConfig,
	getWowFunnelDest,
	getWowFunnelFromWfm,
	getWowFunnelSlug,
	isKnownWowFunnel,
	isSameWowFunnelRun,
	logWowFunnelEvent,
	wowFunnelSiteIsPaid,
} from '../../../utils/wow-funnel';
import {
	adoptWowFunnelSite,
	fetchPendingWowFunnelSite,
	forgetWowFunnelRun,
	startWowFunnelSite,
	wowFunnelSiteHasCartItems,
} from '../../../utils/wow-funnel-site';
import { getOnboardingPostCheckoutDestination } from '../../helpers/get-onboarding-post-checkout-destination';
import { getUseMyDomainModeDestination } from '../../helpers/get-use-my-domain-mode-destination';
import { useSkipPlansStep } from '../../helpers/skip-plans-step';
import { withLocale } from '../../helpers/with-locale';
import { usePurchasePlanNotification } from '../../internals/hooks/use-purchase-plan-notification';
import { useFlowState } from '../../internals/state-manager/store';
import { STEPS } from '../../internals/steps';
import { getRequestedSiteName } from '../../internals/steps-repository/create-site/requested-site-name';
import { markLaunchBigSkyHandoff } from '../../internals/steps-repository/launch-big-sky/handoff';
import { createTransferIntent } from '../../internals/steps-repository/post-checkout/transfer-intent';
import {
	getProcessingErrorReason,
	ProcessingResult,
} from '../../internals/steps-repository/processing-step/constants';
import { type FlowV2, type ProvidedDependencies, type SubmitHandler } from '../../internals/types';
import { getOnboardingStepperPosition } from './step-counter-config';
import type { WowFunnelDest } from '../../../utils/wow-funnel';
import type { DomainSuggestion } from '@automattic/api-core';
import type { Store } from 'redux';

const DOMAIN_LOOKUP_TIMEOUT_MS = 5000;

// The onboard store keeps a domain the user removed at checkout, so the cart item alone does not
// prove the domain was bought for this site. Its setup pages are an error page when wpcom has no
// record of the domain or refuses the request, and they belong to another site when the domain
// is already on one.
async function isDomainOnSite( domainName: string, siteId: number ): Promise< boolean > {
	let timer: ReturnType< typeof setTimeout > | undefined;
	// A stalled request must not keep a paying customer on the processing screen.
	const timeout = new Promise< boolean >( ( resolve ) => {
		timer = setTimeout( () => resolve( true ), DOMAIN_LOOKUP_TIMEOUT_MS );
	} );
	const lookup = fetchDomain( domainName ).then(
		( domain ) => ! siteId || Number( domain.blog_id ) === siteId,
		( error ) => {
			// wpcom answered and refused: the setup page gets the same answer. After a network error
			// or a 5xx the purchase can still exist, and the setup page requests the domain again.
			const status = Number( ( error as { status?: number } )?.status );
			const isClientError = status >= 400 && status < 500;
			return ! isClientError && ( error as Error )?.name !== 'InvalidDomainError';
		}
	);

	try {
		return await Promise.race( [ lookup, timeout ] );
	} finally {
		clearTimeout( timer );
	}
}

/**
 * Where a funnel run lands once it is paid for.
 *
 * Shared by the ordinary run — where it becomes checkout's `redirect_to` — and by a resumed one,
 * which hands the same URL to checkout itself. The two must not drift: a resumed purchase that
 * lost this would end up on My Home rather than on the site the funnel just built.
 * @param options               Options.
 * @param options.funnelSlug    The funnel being run.
 * @param options.dest          Where the CTA asked to land.
 * @param options.siteSlug      The funnel site's slug.
 * @param options.siteId        The funnel site's blog ID.
 * @param options.blueprintSlug Blueprint being built, for the site-spec hand-off.
 * @param options.customThemeBuild Whether the run asked for a generated theme (build=custom-theme).
 * @param options.ref           Referrer to carry through.
 * @param options.locale        Flow locale.
 * @returns The URL to land on after checkout.
 */
function getWowFunnelPostCheckoutDestination( {
	funnelSlug,
	dest,
	siteSlug,
	siteId,
	blueprintSlug,
	customThemeBuild,
	ref,
	locale,
}: {
	funnelSlug: string;
	dest: WowFunnelDest;
	siteSlug: string;
	siteId: number;
	blueprintSlug?: string | null;
	customThemeBuild?: boolean;
	ref?: string | null;
	locale: string;
} ): string {
	const { interstitials } = getWowFunnelConfig( funnelSlug );

	// site-spec: the funnel's follow-up (e.g. the blueprint import) is already running
	// server-side, so site-spec only waits on it and hands over. It must not start one — see the
	// funnel guard on its kickoff effect.
	if ( interstitials.includes( 'site-spec' ) ) {
		return getBlueprintArchiveSiteSpecUrl( {
			siteSlug,
			siteId,
			blueprintSlug: blueprintSlug ?? '',
			ref,
			wowFunnel: funnelSlug,
			customThemeBuild,
		} );
	}

	// Hand off through the funnel's own post-checkout page rather than pointing checkout straight
	// at the built site: the readiness wait has to be on a page the customer reaches after paying.
	return addQueryArgs(
		withLocale( `/setup/${ ONBOARDING_FLOW }/${ STEPS.WOW_FUNNEL_HANDOFF.slug }`, locale ),
		{
			wow_funnel: funnelSlug,
			dest,
			siteSlug,
			// Skip siteId when it's 0/falsy: "0" in the URL poisons the site lookup.
			...( siteId ? { siteId } : {} ),
		}
	);
}

/**
 * The step in the flow's path, if any, allowing for a trailing locale.
 *
 * getStepFromURL() matches `/setup/:flow/:step` exactly, so it misses a step with a locale after it
 * (`/setup/onboarding/wow-funnel-pending/fr`) and reads a bare locale as a step
 * (`/setup/onboarding/fr`). Resume has to get both right: missing the first would send a
 * non-English customer on the pending step back to it forever, and the second is the entry URL
 * the pending step itself sends them to.
 * @returns The step slug, or undefined when the path has none.
 */
function getEntryStepFromURL(): string | undefined {
	const step = matchPath( { path: '/setup/:flow/:step/:lang?' }, window.location.pathname ?? '' )
		?.params?.step;

	return step && ! getLanguageSlugs().includes( step ) ? step : undefined;
}

/**
 * Put a customer who already has an unpaid funnel site back where they stopped.
 *
 * Runs in initialize, which is awaited before the flow renders anything, so a resumed customer
 * never sees a step flash past on the way to their cart. Returning true means a redirect is under
 * way and the flow must not start.
 *
 * Only the bare flow URL is a resume: a CTA click arrives with no step in the path, while working
 * through the run — or refreshing inside it — always carries one, and bouncing those would throw
 * the customer out of the step they are on.
 * @param reduxStore The Calypso store, for the logged-in check and the locale.
 * @returns True when the customer is being redirected and the flow should not render.
 */
async function resumeWowFunnelRun( reduxStore: Store ): Promise< boolean > {
	if ( getEntryStepFromURL() ) {
		return false;
	}

	const queryParams = new URLSearchParams( window.location.search );
	const funnelSlug = getWowFunnelSlug( queryParams );
	if ( ! isKnownWowFunnel( funnelSlug ) || ! isUserLoggedIn( reduxStore.getState() ) ) {
		return false;
	}

	const funnelArgs = getWowFunnelArgs( queryParams );

	// Ask the server, not this browser. sessionStorage remembers the run only in the tab that
	// started it, and it is the customer coming back that this exists to catch. The server drops
	// its pointer as it reads it, so a site since paid for or reverted answers "none" here and a
	// fresh run begins.
	const pending = await fetchPendingWowFunnelSite();
	if ( ! pending ) {
		return false;
	}

	const locale = getCurrentLocaleSlug( reduxStore.getState() ) || '';

	// A different run. Carrying on over the pending site would build this run's checkout on a site
	// built for another, and this run's follow-up (a blueprint import, say) would never run. Tearing
	// that site down on entry would let anyone reloading the URL churn Atomic sites, so ask the
	// customer instead: continue that run, or discard its site and start this one.
	if ( ! isSameWowFunnelRun( pending, funnelSlug, funnelArgs ) ) {
		logWowFunnelEvent( 'pending_run_mismatch', {
			funnel: funnelSlug,
			pending_funnel: pending.funnelSlug,
			blog_id: pending.blogId,
		} );
		browserLocation.assign(
			addQueryArgs(
				withLocale( `/setup/${ ONBOARDING_FLOW }/${ STEPS.WOW_FUNNEL_PENDING.slug }`, locale ),
				getQueryArgs( window.location.href )
			)
		);
		return true;
	}

	// Adopt before redirecting, so create-site consumes this site rather than asking for one the
	// server will refuse. When the adoption cannot be stored there is nowhere to record that the
	// resume happened, and every entry would resume all over again — so let the flow start and let
	// create-site's own throttle fallback reach the same site.
	if ( ! adoptWowFunnelSite( pending, funnelSlug, funnelArgs ) ) {
		logWowFunnelEvent( 'resume_not_remembered', {
			funnel: funnelSlug,
			blog_id: pending.blogId,
		} );
		return false;
	}
	const [ , plansUrl ] = getOnboardingPostCheckoutDestination( {
		flowName: ONBOARDING_FLOW,
		locale,
		siteSlug: pending.siteSlug,
	} );

	// Something in the cart means they reached checkout and did not pay, so show them exactly
	// that. An empty one means they never picked a plan.
	if ( await wowFunnelSiteHasCartItems( pending.blogId ) ) {
		logWowFunnelEvent( 'resumed_at_checkout', {
			funnel: funnelSlug,
			blog_id: pending.blogId,
		} );

		// goToCheckout persists the post-checkout destination, which flow entry clears on its way
		// in — without it a resumed purchase would land on My Home instead of the site the funnel
		// built.
		goToCheckout( {
			flowName: ONBOARDING_FLOW,
			stepName: 'plans',
			siteSlug: pending.siteSlug,
			destination: getWowFunnelPostCheckoutDestination( {
				funnelSlug,
				dest: getWowFunnelDest( queryParams, funnelSlug ),
				siteSlug: pending.siteSlug,
				siteId: pending.blogId,
				blueprintSlug: queryParams.get( 'blueprint' ),
				customThemeBuild: isBlueprintCustomThemeBuild( queryParams ),
				ref: queryParams.get( 'ref' ),
				locale,
			} ),
		} );
		return true;
	}

	logWowFunnelEvent( 'resumed_at_plans', {
		funnel: funnelSlug,
		blog_id: pending.blogId,
	} );

	// Carry the entry URL's own params, so the resumed run stays a funnel run: wow_funnel, dest
	// and the funnel args all still have work to do downstream.
	browserLocation.assign( addQueryArgs( plansUrl, getQueryArgs( window.location.href ) ) );

	return true;
}

/**
 * Send a preview site's owner, arriving from the badge on their own share link, to launch it.
 *
 * The badge can't tell the owner from a visitor: being signed in to WordPress.com doesn't sign
 * them in to the preview's own domain, so every share-link viewer is sent here with the site in
 * `preview_site`. Only here is it known who is signed in.
 * @param reduxStore The Calypso store, for the logged-in check.
 * @returns True when the owner is being redirected and the flow should not render.
 */
async function goToOwnPreviewSiteLaunch( reduxStore: Store ): Promise< boolean > {
	const { preview_site: previewSite, ...args } = getQueryArgs( window.location.href );
	if ( typeof previewSite !== 'string' || ! isUserLoggedIn( reduxStore.getState() ) ) {
		return false;
	}

	// Resolves to undefined for a site that isn't theirs.
	const site = await resolveSelect( SITE_STORE ).getSite( previewSite );
	if ( ! site?.capabilities?.manage_options ) {
		return false;
	}

	browserLocation.assign(
		addQueryArgs( '/setup/launch-site', { siteSlug: previewSite, hide_free_plan: 1, ...args } )
	);
	return true;
}

// The domain search marks this move on the cart item. The server refuses it without a paid plan.
function isConnectedDomainMove( item: MinimalRequestCartProduct | null | undefined ): boolean {
	const extra = item?.extra;
	return (
		!! item &&
		isDomainMoveInternal( item ) &&
		!! extra &&
		'is_connected_domain_move' in extra &&
		!! extra.is_connected_domain_move
	);
}

// The domain items a run on the Free plan keeps. The server rejects a connected move without a
// plan. The Free plan move dialog promises a run on the Free plan, so with a registered move
// no paid registration stays either.
function getFreePlanDomainCartItems(
	domainCartItems: MinimalRequestCartProduct[]
): MinimalRequestCartProduct[] {
	const allowedItems = domainCartItems.filter( ( item ) => ! isConnectedDomainMove( item ) );

	return allowedItems.some( isDomainMoveInternal )
		? allowedItems.filter( isDomainMoveInternal )
		: allowedItems;
}

async function initialize( reduxStore: Store ) {
	if ( await goToOwnPreviewSiteLaunch( reduxStore ) ) {
		return false as const;
	}

	// Before anything renders: a customer with an unpaid funnel site is sent back to it, and the
	// flow is killed rather than started behind the redirect.
	if ( await resumeWowFunnelRun( reduxStore ) ) {
		return false as const;
	}

	const steps = [
		STEPS.DOMAIN_SEARCH,
		STEPS.USE_MY_DOMAIN,
		STEPS.UNIFIED_PLANS,
		STEPS.SITE_CREATION_STEP,
		STEPS.PROCESSING,
		STEPS.POST_CHECKOUT_ONBOARDING,
		STEPS.WOW_FUNNEL_HANDOFF,
		STEPS.WOW_FUNNEL_PENDING,
		STEPS.SETUP_YOUR_SITE_AI,
	];

	return [
		...stepsWithRequiredLogin( steps ),
		STEPS.PLAYGROUND,
		STEPS.BLUEPRINT,
		STEPS.ZOOM_BLUEPRINT,
		STEPS.ERROR,
	];
}

const onboarding: FlowV2< typeof initialize > = {
	name: ONBOARDING_FLOW,
	isSignupFlow: true,
	__experimentalUseBuiltinAuth: true,
	initialize,
	useTracksEventProps() {
		const query = useQuery();
		// A Playground store reports Commerce from the Playground step on. Read from the URL alone,
		// its plan would change once the Playground adds its ID, and record a second signup start.
		const isPlaygroundStore = isPlaygroundStoreVisit( query );
		const preselectedPlan = isPlaygroundStore
			? PLAN_ECOMMERCE
			: getPreselectedPlan( query, ONBOARDING_FLOW );
		// Reported raw, as the legacy flows reported their declared query dependencies. The
		// coupon stands alone too: WordCamp coupon links name no plan.
		const couponParam = query.get( 'coupon' );
		const storageParam = preselectedPlan && ! isPlaygroundStore ? query.get( 'storage' ) : null;
		// The legacy flow a link came from, such as `import` or `reblogging`.
		const fromFlow = query.get( 'flow' );

		// A new object each render would record a new signup start, so this has to be memoised.
		return useMemo( () => {
			// The redirect collapses the legacy flows' `flow` values into `onboarding`. This is
			// how that traffic stays separable.
			const signupStartProperties = {
				...( preselectedPlan ? { preselected_plan: preselectedPlan } : {} ),
				...( couponParam ? { coupon: couponParam } : {} ),
				...( storageParam ? { storage: storageParam } : {} ),
				...( fromFlow ? { from_flow: fromFlow } : {} ),
			};

			return {
				isLoading: false,
				eventsProperties:
					preselectedPlan || couponParam || fromFlow
						? { [ STEPPER_TRACKS_EVENT_SIGNUP_START ]: signupStartProperties }
						: {},
			};
		}, [ preselectedPlan, couponParam, storageParam, fromFlow ] );
	},
	useStepsProps() {
		// The site-selected signup flow records its own completion before checkout, so the
		// hand-off's processing pass must not record a second one.
		const isSiteSelectedHandOff = useQuery().get( 'ref' ) === SITE_SELECTED_REF;

		// Trying again runs site creation again, which only helps once this run has made its site:
		// it then reuses that site and fills its cart again. Before that, it would ask for the same
		// name again, and a refused name such as `blog_name_exists` would only be refused again. A
		// run that asked for no name cannot tell its site apart, so it would make a second site.
		const createdSite = useFlowState< typeof initialize >().get( 'createdSite' );
		const canRetryProcessing = useSelect(
			( select ) => {
				const requestedName = getRequestedSiteName(
					( select( ONBOARD_STORE ) as OnboardSelect ).getSiteUrl(),
					( select( ONBOARD_STORE ) as OnboardSelect ).getSelectedDomain()
				);
				return (
					( select( STEPPER_INTERNAL_STORE ) as StepperInternalSelect ).getStepData()
						?.errorReason === getProcessingErrorReason( ProcessingResult.FAILURE ) &&
					!! requestedName &&
					createdSite?.requestedName === requestedName
				);
			},
			[ createdSite?.requestedName ]
		);

		// The cart refused an item, such as a domain that is no longer available. Trying again asks
		// for the same item, so it would be refused again.
		const isCartRejection = useSelect(
			( select ) =>
				!! ( select( STEPPER_INTERNAL_STORE ) as StepperInternalSelect ).getStepData()
					?.isCartRejection,
			[]
		);

		return {
			[ STEPS.PROCESSING.slug ]: { skipSignupComplete: isSiteSelectedHandOff },
			[ STEPS.ERROR.slug ]: { showRetry: canRetryProcessing && ! isCartRejection },
		};
	},
	useStepNavigation( currentStepSlug, navigate ) {
		const flowName = this.name;
		const skipPlansStep = useSkipPlansStep( navigate, flowName, currentStepSlug );
		const {
			setDomain,
			setDomainCartItem,
			setDomainCartItems,
			setPlanCartItem,
			setProductCartItems,
			setSiteUrl,
			setSignupDomainOrigin,
			setHideFreePlan,
		} = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const locale = useFlowLocale();
		const { signupDomainOrigin, planCartItem, domainCartItem, domainCartItems, blueprint } =
			useSelect(
				( select ) => ( {
					signupDomainOrigin: ( select( ONBOARD_STORE ) as OnboardSelect ).getSignupDomainOrigin(),
					planCartItem: ( select( ONBOARD_STORE ) as OnboardSelect ).getPlanCartItem(),
					domainCartItem: ( select( ONBOARD_STORE ) as OnboardSelect ).getDomainCartItem(),
					domainCartItems: ( select( ONBOARD_STORE ) as OnboardSelect ).getDomainCartItems(),
					blueprint: ( select( ONBOARD_STORE ) as OnboardSelect ).getBlueprint(),
				} ),
				[]
			);
		const queryParams = useQuery();
		const shouldSkipPlans = shouldSkipPlansStep( queryParams, planCartItem, ONBOARDING_FLOW );
		const isFreePlanPreselected = isPreselectedFreePlan( queryParams, ONBOARDING_FLOW );
		const coupon = queryParams.get( 'coupon' );
		const refParameter = queryParams.get( 'ref' );
		// A site-selected purchase finishes in this flow, but lands and completes as that flow.
		const postCheckoutFlowName = refParameter === SITE_SELECTED_REF ? SITE_SELECTED_REF : flowName;
		const siteSlugParam = queryParams.get( 'siteSlug' );
		const siteIdParam = queryParams.get( 'siteId' );

		const { setShouldShowNotification } = usePurchasePlanNotification();

		const playgroundId = queryParams.get( 'playground' );
		const isPlaygroundStore = isPlaygroundStoreRun( queryParams );
		const playgroundStoreQueryArgs = isPlaygroundStore ? { intent: 'woocommerce' } : {};
		const buildDest = queryParams.get( 'build_dest' );
		const blueprintArchiveSlug = getStandaloneBlueprintArchiveSlug(
			blueprint,
			playgroundId,
			buildDest
		);
		// build_dest=simple: the blueprint goes onto the Simple site the flow creates, on the free
		// plan, and the spec interview still runs. No plans grid and no checkout — the run is
		// decided by the CTA, the way a preselected plan decides it for the paid flows.
		const blueprintSimpleSlug = getStandaloneBlueprintSimpleSlug(
			blueprint,
			playgroundId,
			buildDest
		);
		const wowFunnelSlug = getWowFunnelSlug( queryParams );
		const wowFunnelDest = getWowFunnelDest( queryParams, wowFunnelSlug );
		// From the Reader's "Create a site to reblog": the run ends in the new site's editor.
		const blogPostToReblog = queryParams.get( 'blog_post' );
		// The legacy flow a link came from, which signup start reports.
		const fromFlow = queryParams.get( 'flow' );
		// From `/start/import`: onboarding ends in site migration, which brings the content over.
		const isImport = fromFlow === 'import';
		// Every URL that re-enters onboarding must keep these, or it forgets where to land.
		const persistedQueryArgs = {
			...( blogPostToReblog ? { blog_post: blogPostToReblog } : {} ),
			...( fromFlow ? { flow: fromFlow } : {} ),
		};
		const hasCustomDestination = !! blogPostToReblog || isImport;

		/**
		 * Returns where to land after checkout, or `defaultDestination` when nothing overrides it.
		 */
		const getPostCheckoutDestination = async (
			providedDependencies: ProvidedDependencies,
			planCartItem: MinimalRequestCartProduct | null,
			defaultDestination: string
		): Promise< string > => {
			// Every funnel ends on the built site. A funnel with Calypso-side work hops to that
			// interstitial first; the interstitial owns the readiness wait and the hand-off, via
			// the same helpers used below, so a funnel's terminal behaviour is identical either
			// way. A funnel with no interstitials waits and hands over right here.
			if ( isKnownWowFunnel( wowFunnelSlug ) ) {
				const siteSlug = providedDependencies.siteSlug as string;
				const siteId = providedDependencies.siteId as number;

				// The run is over. Without this the remembered site outlives it for the whole
				// browser session, and the next CTA click resumes this site instead of building
				// a new one — offering a renewal of the plan just bought for it.
				clearWowFunnelSite();

				logWowFunnelEvent( 'post_checkout_handoff', {
					funnel: wowFunnelSlug,
					blog_id: siteId,
					dest: wowFunnelDest,
				} );

				return getWowFunnelPostCheckoutDestination( {
					funnelSlug: wowFunnelSlug,
					dest: wowFunnelDest,
					siteSlug,
					siteId,
					blueprintSlug: queryParams.get( 'blueprint' ),
					customThemeBuild: isBlueprintCustomThemeBuild( queryParams ),
					ref: refParameter,
					locale,
				} );
			}

			if ( blogPostToReblog && providedDependencies.siteSlug ) {
				return addQueryArgs( `/post/${ providedDependencies.siteSlug }`, {
					url: blogPostToReblog,
				} );
			}

			if ( isImport && providedDependencies.siteSlug ) {
				return addQueryArgs( `/setup/${ SITE_MIGRATION_FLOW }`, {
					siteSlug: providedDependencies.siteSlug,
				} );
			}

			if ( ! providedDependencies.hasExternalTheme && providedDependencies.hasPluginByGoal ) {
				return `/home/${ providedDependencies.siteSlug }`;
			}

			if ( playgroundId || blueprint ) {
				// Check if the user selected the free plan
				const isFree =
					! planCartItem || isPlanProductFree( {} as unknown as State, planCartItem?.product_id );

				if ( isFree && playgroundId ) {
					// Redirect free plan users to a home page
					return `/home/${ providedDependencies.siteSlug }`;
				}

				const params: Record< string, string | number > = {
					siteSlug: providedDependencies.siteSlug as string,
					siteId: providedDependencies.siteId as number,
				};

				// build_dest=simple: land on the AI site-spec too, which starts the Simple
				// blueprint import on the site just created and, on confirm, waits for it,
				// applies the spec and hands over to the site's own editor. The blueprint step
				// already verified the blueprint exists for a Simple build.
				if ( blueprintSimpleSlug ) {
					return getBlueprintArchiveSiteSpecUrl( {
						siteSlug: providedDependencies.siteSlug as string,
						siteId: providedDependencies.siteId as number,
						blueprintSlug: blueprintSimpleSlug,
						ref: refParameter,
						simpleImport: true,
						specMeta: getSpecMetaFromQuery( queryParams ),
					} );
				}

				// build_dest=wow: skip the Playground-based importer and land on the AI
				// site-spec, which kicks off the background transfer-to-Atomic +
				// blueprint-archive import and, on confirm, polls the import and
				// redirects to the Site Editor. The blueprint step already verified the
				// archive exists (and stripped build_dest when it does not).
				if ( blueprintArchiveSlug ) {
					return getBlueprintArchiveSiteSpecUrl( {
						siteSlug: providedDependencies.siteSlug as string,
						siteId: providedDependencies.siteId as number,
						blueprintSlug: blueprintArchiveSlug,
						ref: refParameter,
						customThemeBuild: isBlueprintCustomThemeBuild( queryParams ),
					} );
				}

				if ( playgroundId ) {
					Object.assign( params, { playground: playgroundId }, playgroundStoreQueryArgs );
				} else if ( blueprint ) {
					params.blueprint = blueprint;
				}

				return addQueryArgs( withLocale( '/setup/site-setup/importerPlayground', locale ), params );
			}

			if ( refParameter === WOO_HOSTING_SOLUTIONS_REF && providedDependencies.siteSlug ) {
				const siteSlug = providedDependencies.siteSlug as string;
				const site = await resolveSelect( SITE_STORE ).getSite( siteSlug );
				const adminUrl = site?.options?.admin_url ?? `https://${ siteSlug }/wp-admin/`;
				return `${ adminUrl }admin.php?page=wc-admin`;
			}

			// AI Launchpad and no-guidance sites land in wp-admin instead of My Home.
			if ( providedDependencies.siteSlug ) {
				const siteSlug = providedDependencies.siteSlug as string;
				const site = await resolveSelect( SITE_STORE ).getSite( siteSlug );
				const adminUrl = site?.options?.admin_url ?? `https://${ siteSlug }/wp-admin/`;
				const destination = getLaunchpadDestination( site?.options, adminUrl );
				if ( destination ) {
					return destination;
				}
			}

			return defaultDestination;
		};

		/**
		 * A Playground store buys Commerce, which the import needs. Its run starts on the Playground
		 * step, so the entry reset doesn't seed the cart, and the cart can still hold an earlier
		 * run's items.
		 */
		const seedPlaygroundStoreCart = () => {
			setPlanCartItem( { product_slug: PLAN_ECOMMERCE } );
			setProductCartItems( [] );
		};

		/**
		 * With a plan already in the cart the plans step has nothing left to ask, so the flow
		 * goes straight to site creation. The free-plan branch in the plans handler below only
		 * applies when no plan was picked, so nothing is skipped here.
		 */
		const navigateAfterDomain = ( { requiresPaidPlan = false } = {} ) => {
			// Seeded again here: a run continued in another tab starts with that tab's cart.
			if ( isPlaygroundStore ) {
				seedPlaygroundStoreCart();
				setSignupCompleteFlowName( flowName );

				return navigate( 'create-site', undefined, false );
			}

			// A Simple blueprint build is a free-plan run by definition, so the plans grid has
			// nothing to ask either. Same bookkeeping as the free branch of the plans handler
			// below. A connected or transferred domain is the exception: it needs a paid plan, so
			// that run still picks one on the grid and reaches the same destination through
			// checkout's redirect.
			if ( blueprintSimpleSlug && ! requiresPaidPlan ) {
				setPlanCartItem( null );
				setProductCartItems( [] );
				setSignupDomainOrigin(
					signupDomainOrigin === 'choose-later' ? signupDomainOrigin : SIGNUP_DOMAIN_ORIGIN.FREE
				);
				setSignupCompleteFlowName( flowName );

				return navigate( 'create-site', undefined, false );
			}

			// A domain that needs a paid plan can't stay on a preselected Free plan, so the grid
			// asks for one, with Free hidden.
			if ( ! shouldSkipPlans || ( requiresPaidPlan && isFreePlanPreselected ) ) {
				return navigate( 'plans' );
			}

			setSignupCompleteFlowName( flowName );
			return skipPlansStep( planCartItem?.product_slug ?? PLAN_FREE );
		};

		const submit: SubmitHandler< typeof initialize > = async ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;
			switch ( slug ) {
				case 'domains': {
					if ( ! providedDependencies ) {
						throw new Error( 'No provided dependencies found' );
					}

					if ( providedDependencies.navigateToUseMyDomain ) {
						const currentQueryArgs = getQueryArgs( window.location.href );

						const useMyDomainURL = addQueryArgs( 'use-my-domain', {
							...currentQueryArgs,
							initialQuery: providedDependencies.lastQuery,
						} );

						return navigate( useMyDomainURL as typeof currentStepSlug );
					}

					const submittedDomain = providedDependencies.domainItem as
						MinimalRequestCartProduct | undefined;
					const submittedCart = providedDependencies.domainCart as MinimalRequestCartProduct[];
					const pickedPlan = isFreePlanPreselected
						? ( providedDependencies.planCartItem as MinimalRequestCartProduct | null | undefined )
						: undefined;
					const domainCart =
						pickedPlan === null ? getFreePlanDomainCartItems( submittedCart ?? [] ) : submittedCart;

					setSiteUrl( providedDependencies.siteUrl as string );
					setDomain( providedDependencies.suggestion as DomainSuggestion );
					setDomainCartItem( pickedPlan === null ? domainCart[ 0 ] : submittedDomain );
					setDomainCartItems( domainCart );
					setSignupDomainOrigin( providedDependencies.signupDomainOrigin as string );

					// The domain warning can replace a paid choice left over after going back.
					if ( pickedPlan !== undefined ) {
						setPlanCartItem( pickedPlan );
						setSignupCompleteFlowName( flowName );
						return skipPlansStep( pickedPlan?.product_slug ?? PLAN_FREE );
					}

					return navigateAfterDomain( {
						requiresPaidPlan: isConnectedDomainMove( submittedDomain ),
					} );
				}
				case 'use-my-domain': {
					const modeDestination = getUseMyDomainModeDestination( providedDependencies );
					if ( modeDestination ) {
						return navigate(
							modeDestination.destination as typeof currentStepSlug,
							undefined,
							modeDestination.replace
						);
					}

					if ( providedDependencies && 'domainCartItem' in providedDependencies ) {
						setSignupDomainOrigin( SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN );
						setHideFreePlan( true );
						setDomainCartItem( providedDependencies.domainCartItem );

						return navigateAfterDomain( { requiresPaidPlan: true } );
					}

					return navigateAfterDomain();
				}
				case 'plans': {
					const cartItems = providedDependencies.cartItems;
					const [ pickedPlan, ...products ] = cartItems ?? [];

					setPlanCartItem( pickedPlan );

					if ( ! pickedPlan ) {
						// Since we're removing the paid domain, it means that the user chose to continue
						// with a free domain. Because signupDomainOrigin should reflect the last domain
						// selection status before they land on the checkout page, this value can be
						// 'free' or 'choose-later'
						if ( signupDomainOrigin === 'choose-later' ) {
							setSignupDomainOrigin( signupDomainOrigin );
						} else {
							setSignupDomainOrigin( SIGNUP_DOMAIN_ORIGIN.FREE );
						}

						const freePlanDomainCartItems = getFreePlanDomainCartItems( domainCartItems ?? [] );
						if ( freePlanDomainCartItems.length !== ( domainCartItems?.length ?? 0 ) ) {
							setDomainCartItems( freePlanDomainCartItems );
							// The domain step makes the first cart item the selected domain.
							setDomainCartItem( freePlanDomainCartItems[ 0 ] );
						} else if ( isConnectedDomainMove( domainCartItem ) ) {
							setDomainCartItem( undefined );
						}
					}

					// Make sure to put the rest of products into the cart, e.g. the storage add-ons.
					setProductCartItems( products.filter( ( product ) => product !== null ) );

					setSignupCompleteFlowName( flowName );

					return navigate( 'create-site', undefined, false );
				}
				case 'create-site':
					return navigate( 'processing', undefined, true );
				case 'wow-funnel-handoff':
					// Success replaces location with the built site itself, so the only thing
					// that reaches navigation here is a failed or timed-out wait.
					return navigate( STEPS.ERROR.slug, { errorReason: 'wow_funnel_handoff_failed' } );
				case 'error':
					// Only shown after a processing failure. Site creation reuses the site it made and
					// fills its cart again. Replaced so Back skips the error step.
					if ( providedDependencies?.action === 'retry' ) {
						return navigate( 'create-site', undefined, true );
					}
					return;
				case 'post-checkout-onboarding': {
					setShouldShowNotification( providedDependencies?.siteId as number );
					return navigate( 'processing' );
				}
				case 'setup-your-site-ai': {
					const setupChoice = providedDependencies?.setupChoice;
					const siteSlug = providedDependencies?.siteSlug as string;
					const siteId = providedDependencies?.siteId as number | string | undefined;
					const prompt = providedDependencies?.prompt as string | undefined;
					const graph = providedDependencies?.graph as BuildWowGraph | undefined;

					const openLegacyBuilder = () => {
						markLaunchBigSkyHandoff( siteSlug );
						browserLocation.assign(
							addQueryArgs( `/setup/${ SITE_SETUP_FLOW }/${ STEPS.LAUNCH_BIG_SKY.slug }`, {
								siteSlug,
								// Skip siteId when it's 0/falsy: useSiteData returns 0 before
								// the site object hydrates, and "0" in the URL poisons the
								// next page's site lookup.
								...( siteId && siteId !== '0' ? { siteId } : {} ),
								fromPostCheckoutSetupSite: '1',
								...( refParameter ? { ref: refParameter } : {} ),
								...( prompt ? { prompt } : {} ),
							} )
						);
					};

					switch ( setupChoice ) {
						case 'build-with-ai':
							openLegacyBuilder();
							return;
						case 'generate-theme': {
							const exampleSearchParams = queryParams.has( 'starter' )
								? queryParams
								: new URLSearchParams( window.location.search );

							if ( isExampleRunsEnabled() && exampleSearchParams.has( 'starter' ) ) {
								const exampleKeys = exampleSearchParams.getAll( 'starter' );
								const exampleKey =
									exampleKeys.length === 1 && isValidExampleKey( exampleKeys[ 0 ] )
										? exampleKeys[ 0 ]
										: null;

								if ( ! exampleKey ) {
									return navigate( 'error' as typeof currentStepSlug, {
										errorReason: 'example_run_invalid_example',
									} );
								}

								let exampleSiteId = parsePositiveSiteId( siteId );
								if ( ! exampleSiteId && siteSlug ) {
									try {
										const site = await resolveSelect( SITE_STORE ).getSite( siteSlug );
										exampleSiteId = parsePositiveSiteId( site?.ID );
									} catch {
										exampleSiteId = null;
									}
								}

								if ( ! exampleSiteId ) {
									return navigate( 'error' as typeof currentStepSlug, {
										errorReason: 'example_run_missing_site',
									} );
								}

								browserLocation.assign(
									addQueryArgs( '/setup/ai-site-builder-spec/site-spec', {
										starter: exampleKey,
										site_id: exampleSiteId,
										...( refParameter ? { ref: refParameter } : {} ),
									} )
								);
								return;
							}

							// Provision an Atomic (WP Cloud) site up front so the custom
							// AI-generated theme can be installed, then hand off to the build-wow
							// site-spec step.
							const siteIdentifier = getBuildWowSiteIdentifier( {
								siteSlug,
								siteId,
							} );

							if ( ! siteIdentifier ) {
								logBuildWowEvent( 'start_missing_site', {
									site_slug: siteSlug,
									site_id: siteId,
								} );
								return navigate( 'error' as typeof currentStepSlug, {
									errorReason: 'build_wow_missing_site',
								} );
							}

							let buildWowBlogId: number | undefined;
							try {
								buildWowBlogId = ( await requestBuildWowSite( siteIdentifier ) )?.blog_id;
								logBuildWowEvent( 'start_success', {
									site_identifier: siteIdentifier,
								} );
							} catch ( error ) {
								logBuildWowEvent( 'start_error', {
									site_identifier: siteIdentifier,
									error: error instanceof Error ? error.message : String( error ),
								} );
								// The server turns a store away when it will not build it, for example
								// while its store builder is switched off; the store still gets the
								// legacy builder.
								if (
									providedDependencies?.buildsStore &&
									( error as { code?: string } )?.code === 'site_not_eligible'
								) {
									logBuildWowEvent( 'start_store_legacy_fallback', {
										site_identifier: siteIdentifier,
									} );
									openLegacyBuilder();
									return;
								}
								return navigate( 'error' as typeof currentStepSlug, {
									errorReason: 'build_wow_start_failed',
								} );
							}

							// The chooser can submit before it has loaded the site, without its ID;
							// the build-wow start answers with it.
							const specSiteId = siteId && String( siteId ) !== '0' ? siteId : buildWowBlogId;

							browserLocation.assign(
								getBuildWowSiteSpecUrl( {
									siteSlug,
									siteId: specSiteId,
									ref: refParameter,
									graph,
								} )
							);
							return;
						}
						case 'ai-tool':
						case 'blank-site': {
							const site = await resolveSelect( SITE_STORE ).getSite( siteSlug );
							const adminUrl = site?.options?.admin_url ?? `https://${ siteSlug }/wp-admin/`;

							if ( refParameter === WOO_HOSTING_SOLUTIONS_REF ) {
								browserLocation.assign( `${ adminUrl }admin.php?page=wc-admin` );
								return;
							}

							const siteSetupDestination =
								setupChoice === 'ai-tool' && getSiteSetupDestination( site?.options, adminUrl );
							if ( siteSetupDestination ) {
								// Site Setup opens its AI tool view on `start=ai-tool`.
								browserLocation.assign(
									addQueryArgs( siteSetupDestination, { start: 'ai-tool' } )
								);
								return;
							}

							browserLocation.assign(
								getLaunchpadDestination( site?.options, adminUrl ) ?? `/home/${ siteSlug }`
							);
							return;
						}
						default:
							return;
					}
				}
				case 'processing': {
					if (
						providedDependencies.processingResult === ProcessingResult.NO_ACTION &&
						siteSlugParam
					) {
						// No pending action — the user landed on this page directly without
						// completing the prior step (e.g. a direct URL load or page refresh).
						// Redirect back to post-checkout-onboarding so it can set up the
						// pending action and advance the flow normally.
						const transferIntentParam = queryParams.get( 'transfer_intent' );
						browserLocation.replace(
							addQueryArgs( withLocale( '/setup/onboarding/post-checkout-onboarding', locale ), {
								siteSlug: siteSlugParam,
								...( siteIdParam ? { siteId: siteIdParam } : {} ),
								...( refParameter ? { ref: refParameter } : {} ),
								...( transferIntentParam ? { transfer_intent: transferIntentParam } : {} ),
								...persistedQueryArgs,
							} )
						);
						return;
					}

					// Widened because `siteSlug` is only typed on the success result, checked below.
					const dependencies: ProvidedDependencies = providedDependencies;
					const [ defaultDestination, backDestination, backDestinationDomains ] =
						getOnboardingPostCheckoutDestination( {
							flowName: postCheckoutFlowName,
							locale,
							siteSlug: dependencies.siteSlug as string,
						} );
					// 0 when the run has no site ID, which skips the site comparison.
					const purchasedSiteId = Number( dependencies.siteId ?? siteIdParam ) || 0;
					const destination = await getPostCheckoutDestination(
						providedDependencies,
						planCartItem,
						defaultDestination
					);
					if ( providedDependencies.processingResult === ProcessingResult.SUCCESS ) {
						persistSignupDestination( destination );
						setSignupCompleteFlowName( postCheckoutFlowName );
						setSignupCompleteSlug( providedDependencies.siteSlug );

						if ( providedDependencies.goToCheckout ) {
							const siteSlug = providedDependencies.siteSlug as string;

							/**
							 * If the user comes from the Playground onboarding flow,
							 * redirect the user back to Playground to start the import.
							 */
							const redirectTo: string =
								playgroundId &&
								! isPlanProductFree( {} as unknown as State, planCartItem?.product_id )
									? addQueryArgs( withLocale( '/setup/site-setup/importerPlayground', locale ), {
											siteSlug,
											siteId: providedDependencies.siteId,
											playground: playgroundId,
											...playgroundStoreQueryArgs,
										} )
									: addQueryArgs(
											withLocale( '/setup/onboarding/post-checkout-onboarding', locale ),
											{
												siteSlug,
												siteId: providedDependencies.siteId,
												...( refParameter ? { ref: refParameter } : {} ),
												transfer_intent: createTransferIntent(),
											}
										);

							// Leaving checkout must not turn a reblog or an import into plain onboarding.
							// The plans grid prices a coupon only from the URL.
							const checkoutBackQueryArgs = {
								...persistedQueryArgs,
								...( playgroundId ? { playground: playgroundId } : {} ),
								...( hasCustomDestination && refParameter ? { ref: refParameter } : {} ),
								...( coupon ? { coupon } : {} ),
								// Without it, the domain step loses the store's plan and its import.
								...playgroundStoreQueryArgs,
							};

							const checkoutStepperPosition = getOnboardingStepperPosition(
								'checkout',
								shouldSkipPlans
							);

							// replace the location to delete processing step from history.
							browserLocation.replace(
								addQueryArgs( `/checkout/${ encodeURIComponent( siteSlug ) }`, {
									// build_dest=wow, the WoW funnel (dest=editor), a reblog and an import
									// go straight from checkout to their destination — no
									// post-checkout-onboarding hop, no chooser.
									redirect_to:
										blueprintArchiveSlug ||
										blueprintSimpleSlug ||
										isKnownWowFunnel( wowFunnelSlug ) ||
										hasCustomDestination
											? destination
											: redirectTo,
									signup: 1,
									flow: ONBOARDING_FLOW,
									// A skipping visit's last screen was the domain step, so that is where
									// leaving checkout belongs.
									checkoutBackUrl: pathToUrl(
										addQueryArgs(
											shouldSkipPlans ? backDestinationDomains : backDestination,
											checkoutBackQueryArgs
										)
									),
									checkoutBackUrlDomains: pathToUrl(
										addQueryArgs( backDestinationDomains, checkoutBackQueryArgs )
									),
									coupon,
									steps_current: checkoutStepperPosition.current,
									steps_total: checkoutStepperPosition.total,
								} )
							);
						} else if (
							blueprintArchiveSlug ||
							blueprintSimpleSlug ||
							isKnownWowFunnel( wowFunnelSlug ) ||
							hasCustomDestination
						) {
							// build_dest=wow, build_dest=simple, the WoW funnel, a reblog and an import
							// never show the setup-your-site-ai chooser; go straight to their destination.
							// This can stay ahead of the domain branches below: a connected or
							// transferred domain forces a paid plan (use-my-domain hides the free
							// plan), and a paid funnel order's checkout redirect_to is the funnel
							// destination itself, so it never comes back through here.
							browserLocation.replace( destination );
						} else if (
							domainCartItem?.meta &&
							isDomainMapping( domainCartItem ) &&
							( await isDomainOnSite( domainCartItem.meta, purchasedSiteId ) )
						) {
							// A connected domain still has to be pointed at the site once it is paid
							// for, so finish on the setup instructions rather than the chooser or My Home.
							browserLocation.replace(
								dashboardLink( `/domains/${ domainCartItem.meta }/domain-connection-setup` )
							);
						} else if (
							domainCartItem?.meta &&
							isDomainTransfer( domainCartItem ) &&
							( await isDomainOnSite( domainCartItem.meta, purchasedSiteId ) )
						) {
							browserLocation.replace(
								dashboardLink( `/domains/${ domainCartItem.meta }/domain-transfer-setup` )
							);
						} else if (
							refParameter === WOO_HOSTING_SOLUTIONS_REF &&
							isEnabled( 'onboarding/woo-hosting-post-purchase-setup-choice' )
						) {
							return navigate( 'setup-your-site-ai' );
						} else if ( providedDependencies?.postCheckoutBigSky ) {
							return navigate( 'setup-your-site-ai' );
						} else {
							// replace the location to delete processing step from history.
							browserLocation.replace( destination );
						}
					} else {
						// NO_ACTION reaches here only without a siteSlug to send it back with.
						// Replaced so Back skips processing. Pushed, Back re-runs processing, which
						// fails at once and pushes the error step again, once per press.
						return navigate(
							'error' as typeof currentStepSlug,
							{
								errorReason: getProcessingErrorReason( providedDependencies.processingResult ),
								isCartRejection:
									providedDependencies.processingResult === ProcessingResult.FAILURE &&
									providedDependencies.isCartRejection,
							},
							true
						);
					}
					return;
				}
				case 'playground':
				case 'blueprint': {
					if ( isPlaygroundStore ) {
						seedPlaygroundStoreCart();
					}
					const backTo = window.location.pathname + window.location.search;
					return navigate(
						addQueryArgs( 'domains', { back_to: backTo } ) as typeof currentStepSlug
					);
				}
				case 'zoom': {
					// The Zoom partner link: from here the run is the blueprint entry it stands for. What the
					// link leaves out is filled in here; what it names (these, the spec meta, ref) rides along
					// as given. This step is replaced in history, since Back onto it would only forward again.
					const linkParams = new URLSearchParams( window.location.search );
					const defaults: Record< string, string > = {
						blueprint: ZOOM_BLUEPRINT_SLUG,
						build_dest: BLUEPRINT_BUILD_DEST_SIMPLE,
						// The title is the only thing the blueprint's interview would open to ask for.
						site_title: String( translate( 'My Booking Site' ) ),
					};
					return navigate(
						addQueryArgs(
							'blueprint',
							Object.fromEntries(
								Object.entries( defaults ).filter( ( [ key ] ) => ! linkParams.get( key ) )
							)
						) as typeof currentStepSlug,
						undefined,
						true
					);
				}
				default:
					return;
			}
		};

		const goBack = () => {
			switch ( currentStepSlug ) {
				case 'plans':
					return navigate( 'domains' );
				default:
					return window.history.back();
			}
		};

		return { submit, goBack };
	},
	useSideEffect( currentStepSlug ) {
		const reduxDispatch = useReduxDispatch();
		const { resetOnboardStore, setPlanCartItem, setProductCartItems } = useDispatch(
			ONBOARD_STORE
		) as OnboardActions;
		const isLoggedIn = useSelector( isUserLoggedIn );
		const user = useSelector( getCurrentUser );

		/**
		 * Clears every state we're persisting during the flow
		 * when entering it. This is to ensure that the user
		 * starts on a clean slate.
		 */
		useEffect( () => {
			// The route match is the unconstrained `/:flow/:step?/:lang?`, so
			// `/setup/onboarding/es` arrives with the locale in place of a step. Reading it as
			// a step would skip the reset.
			if ( ! currentStepSlug || getLanguageSlugs().includes( currentStepSlug ) ) {
				resetOnboardStore();
				reduxDispatch( setSelectedSiteId( null ) );
				clearStepPersistedState( this.name );
				clearSessionStorageQuery();
				clearSignupDestinationCookie();
				clearSignupCompleteFlowName();
				clearSignupCompleteSlug();
				clearSignupCompleteSiteID();

				// Must follow the reset above, not precede it.
				const query = getCurrentQueryParams();
				const preselectedPlan = getPreselectedPlan( query, ONBOARDING_FLOW );
				const storageAddOn = getPreselectedStorageAddOn( query );

				if ( preselectedPlan && preselectedPlan !== PLAN_FREE ) {
					setPlanCartItem( { product_slug: preselectedPlan } );
				}

				if ( storageAddOn ) {
					setProductCartItems( [ storageAddOn ] );
				}
			}
		}, [
			currentStepSlug,
			reduxDispatch,
			resetOnboardStore,
			setPlanCartItem,
			setProductCartItems,
		] );

		/**
		 * The `site-selected` signup flow hands its purchase over to post-checkout-onboarding
		 * without ever entering this flow, so whatever the store still holds belongs to some
		 * earlier, unfinished run. Left in place, a stale connected-domain cart item would send
		 * processing to that domain's setup page instead of the chooser.
		 */
		useEffect( () => {
			if (
				currentStepSlug === STEPS.POST_CHECKOUT_ONBOARDING.slug &&
				getCurrentQueryParams().get( 'ref' ) === SITE_SELECTED_REF
			) {
				resetOnboardStore();
			}
		}, [ currentStepSlug, resetOnboardStore ] );

		/**
		 * Load Survicate and set visitor traits on each step navigation.
		 *
		 * This runs on every step change to ensure:
		 * - Survicate script loads successfully (retries if initial load failed)
		 * - Visitor traits are updated when user authentication state changes
		 * - Analytics tracking works correctly throughout the onboarding flow
		 */
		useEffect( () => {
			if ( isLoggedIn && user?.email && user?.date ) {
				addSurvicate( { email: user.email, registrationDate: user.date, userId: user.ID } );
			}
		}, [ isLoggedIn, currentStepSlug, user?.email, user?.date, user?.ID ] );

		// Skip the preload when this visit skips the plans step: enrolling someone in a
		// plans-page test they never see only dilutes it.
		useEffect( () => {
			const query = getCurrentQueryParams();

			if ( getPreselectedPlan( query, ONBOARDING_FLOW ) || isPlaygroundStoreVisit( query ) ) {
				return;
			}

			loadExperimentAssignment( 'calypso_plans_page_visual_separation_2025_09_v2' );
		}, [] );

		// WoW funnel: create the Simple site as soon as the customer is in the flow, so its
		// Atomic host builds (and any follow-up work) while they pick a domain and check out.
		// Single-flight — the create-site step consumes the same site rather than creating a
		// second one. Only fires once the funnel step is known (currentStepSlug set) and the
		// user is logged in.
		//
		// The funnel is an internal-only experiment, but the gate lives server-side: /sites/new
		// only honours the option for Automatticians and the plan-gate skip is bound to the
		// option it writes. For anyone else this creates the site the flow would create anyway,
		// with the funnel option ignored.
		useEffect( () => {
			if ( ! currentStepSlug || ! isLoggedIn ) {
				return;
			}
			const queryParams = new URLSearchParams( window.location.search );
			if ( isExampleRunsEnabled() && queryParams.has( 'starter' ) ) {
				return;
			}
			const funnelSlug = getWowFunnelSlug( queryParams );
			const funnelArgs = getWowFunnelArgs( queryParams );
			const fromWfm = getWowFunnelFromWfm( queryParams );
			if ( ! funnelSlug ) {
				return;
			}

			void ( async () => {
				const remembered = getRememberedWowFunnelSite( funnelSlug, funnelArgs );
				if ( remembered ) {
					// A funnel run sells a plan for the site it builds, so a site that already has
					// one must never be resumed: checkout would offer a second plan for a site
					// that does not need one. Resume only while it is still unpaid.
					const site = await resolveSelect( SITE_STORE )
						.getSite( remembered.siteSlug )
						.catch( () => undefined );

					if ( ! wowFunnelSiteIsPaid( site ) ) {
						return;
					}

					logWowFunnelEvent( 'remembered_site_already_paid', {
						funnel: funnelSlug,
						blog_id: remembered.blogId,
					} );
					forgetWowFunnelRun( funnelSlug, funnelArgs );
				}

				await startWowFunnelSite( { funnelSlug, funnelArgs, fromWfm } ).catch( () => {
					// Errors are logged in the util; the create-site step retries as a fallback.
				} );
			} )();
		}, [ currentStepSlug, isLoggedIn ] );
	},
};

export default onboarding;
