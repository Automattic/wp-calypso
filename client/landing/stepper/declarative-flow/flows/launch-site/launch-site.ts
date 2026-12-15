import { DomainProductSlugs, fetchShoppingCart, launchSite } from '@automattic/api-core';
import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { browserLocation } from '@automattic/calypso-url';
import {
	addProductsToCart,
	clearStepPersistedState,
	LAUNCH_SITE_FLOW,
} from '@automattic/onboarding';
import { useQuery as useApiQuery } from '@tanstack/react-query';
import { resolveSelect, select, useDispatch, useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs, getQueryArgs } from '@wordpress/url';
import { useEffect } from 'react';
import { useQueryProductsList } from 'calypso/components/data/query-products-list';
import { useMyDomainInputMode } from 'calypso/components/domains/connect-domain-step/constants';
import { buildDashboardLink } from 'calypso/dashboard/app/routing';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { ONBOARD_STORE, SITE_STORE } from 'calypso/landing/stepper/stores';
import { getCurrentQueryParams } from 'calypso/landing/stepper/utils/get-current-query-params';
import { getSingleMappingDomain } from 'calypso/landing/stepper/utils/get-single-mapping-domain';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import { SIGNUP_DOMAIN_ORIGIN } from 'calypso/lib/analytics/signup';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import {
	supportsPrivacyProtectionPurchase,
	updatePrivacyForDomain,
} from 'calypso/lib/cart-values/cart-items';
import {
	BLACK_FRIDAY_2026_COUPON,
	isBlackFriday2026Active,
} from 'calypso/lib/promotions/black-friday-2026';
import {
	getLaunchCheckoutUrl,
	getLaunchDestination,
	getLaunchReturnUrl,
	type LaunchParams,
} from 'calypso/lib/site-launch/destination';
import {
	clearSignupCompleteFlowName,
	clearSignupCompleteSiteID,
	clearSignupCompleteSlug,
	clearSignupDestinationCookie,
	persistSignupDestination,
	setSignupCompleteFlowName,
	setSignupCompleteSlug,
} from 'calypso/signup/storageUtils';
import { useDispatch as useReduxDispatch, useSelector } from 'calypso/state';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { successNotice } from 'calypso/state/notices/actions';
import { getProductsList } from 'calypso/state/products-list/selectors/get-products-list';
import { getUseMyDomainModeDestination } from '../../helpers/get-use-my-domain-mode-destination';
import { STEPS } from '../../internals/steps';
import { ProcessingResult } from '../../internals/steps-repository/processing-step/constants';
import { getLaunchSiteSteps } from './get-launch-site-steps';
import type { FlowV2, SubmitHandler } from '../../internals/types';
import type { OnboardActions, OnboardSelect, SiteSelect } from '@automattic/data-stores';
import type { MinimalRequestCartProduct, ResponseCart } from '@automattic/shopping-cart';
import type { Store } from 'redux';

// The cart endpoint occasionally leaves a request unanswered while asking again succeeds at once,
// so the read makes several attempts, with the same limit as `findCartKeyFromSiteSlug`. On a slow
// connection, a cart can take over a second to answer. The user waits on the processing screen.
const CART_READ_ATTEMPTS = 3;
const CART_READ_ATTEMPT_TIMEOUT_MS = 5000;

// The first cart to answer, or null when none answers in time. A request that runs out of time
// cannot be aborted, so later attempts keep waiting on it, and a slow answer still counts.
function readCart( requests: Promise< ResponseCart >[] ): Promise< ResponseCart | null > {
	let timer: ReturnType< typeof setTimeout > | undefined;
	const timeout = new Promise< null >( ( resolve ) => {
		timer = setTimeout( () => resolve( null ), CART_READ_ATTEMPT_TIMEOUT_MS );
	} );

	return Promise.race( [ ...requests, timeout ] ).finally( () => clearTimeout( timer ) );
}

/**
 * The connection for `domain` as the site's cart holds it, or null. Adding to the cart swallows its
 * own failures, so this reads back the cart checkout will open, which is keyed by site ID.
 */
async function findMappingInCart( siteId: number, domain: string ): Promise< string | null > {
	const requests: Promise< ResponseCart >[] = [];

	try {
		for ( let attempt = 1; attempt <= CART_READ_ATTEMPTS; attempt++ ) {
			requests.push( fetchShoppingCart( siteId ) );
			const cart = await readCart( requests );

			if ( cart ) {
				const mapping = cart.products.find(
					( product ) =>
						product.product_slug === DomainProductSlugs.DOMAIN_MAPPING &&
						product.meta.toLowerCase() === domain.toLowerCase()
				);

				return mapping?.meta ?? null;
			}
		}
	} catch {
		// An error answer, unlike silence, won't change by asking again.
	}

	return null;
}

// Mirrors the event legacy signup records when it auto-skips a step, keyed by the legacy step names.
function recordExcludedStep( step: 'domains-launch' | 'plans-launch', value: string ) {
	recordTracksEvent( 'calypso_signup_actions_exclude_step', {
		flow: LAUNCH_SITE_FLOW,
		step,
		value,
	} );
}

/**
 * During the Black Friday sale, a preview's launch link gets the sale coupon, unless it brings its
 * own. Only preview links send `hide_free_plan`. The coupon goes in the URL, where the plans step
 * and checkout read it.
 */
function addBlackFridayCoupon() {
	const query = getCurrentQueryParams();

	if (
		! isBlackFriday2026Active() ||
		query.get( 'hide_free_plan' ) !== '1' ||
		query.get( 'coupon' )
	) {
		return;
	}

	window.history.replaceState(
		window.history.state,
		'',
		addQueryArgs( window.location.href, { coupon: BLACK_FRIDAY_2026_COUPON } )
	);
}

async function initialize( reduxStore: Store ) {
	// Before the login check, so the coupon survives the trip to log in.
	addBlackFridayCoupon();

	// Logged-out users are sent to log in, which comes back with a page load that runs this again.
	if ( ! isUserLoggedIn( reduxStore.getState() ) ) {
		return stepsWithRequiredLogin( getLaunchSiteSteps( null, null ) );
	}

	const query = getCurrentQueryParams();
	const siteSlug = query.get( 'siteSlug' );
	const siteIdParam = query.get( 'siteId' );
	const site = siteSlug
		? await resolveSelect( SITE_STORE )
				.getSite( siteSlug )
				.catch( () => undefined )
		: undefined;

	// The site-launch step shows the site `siteId` names, when there is one, but the flow launches
	// the one `siteSlug` names, so both must be the same site. Navigating keeps a repeated param's
	// last value, while this reads the first, so a repeated one is refused too.
	const isSiteAmbiguous =
		query.getAll( 'siteSlug' ).length > 1 ||
		query.getAll( 'siteId' ).length > 1 ||
		( !! siteIdParam && siteIdParam !== String( site?.ID ) );

	if ( ! site || isSiteAmbiguous ) {
		browserLocation.replace( '/sites' );
		return false;
	}

	// Unknown domains keep the domain step.
	const domains: { domain: string; wpcom_domain: boolean }[] | null | undefined =
		await resolveSelect( SITE_STORE )
			.getSiteDomains( site.ID )
			.catch( () => null );
	const steps = getLaunchSiteSteps( site, domains );

	if ( ! steps.includes( STEPS.DOMAIN_SEARCH ) ) {
		recordExcludedStep(
			'domains-launch',
			( domains ?? [] )
				.filter( ( domain ) => ! domain.wpcom_domain )
				.map( ( domain ) => domain.domain )
				.join( ', ' )
		);
	}

	if ( ! steps.includes( STEPS.UNIFIED_PLANS ) ) {
		recordExcludedStep( 'plans-launch', site.plan?.product_slug ?? '' );
	}

	return stepsWithRequiredLogin( steps );
}

/**
 * The slugs of the steps `initialize` kept. Stepper stores the resolved steps on the flow, although
 * their type mirrors `initialize`'s promise.
 */
function getStepSlugs( flow: FlowV2< typeof initialize > ): string[] {
	const steps: unknown = flow.getSteps?.();

	return Array.isArray( steps ) ? steps.map( ( step: { slug: string } ) => step.slug ) : [];
}

function getHostname( url: string | undefined ) {
	try {
		return url ? new URL( url ).hostname : undefined;
	} catch {
		return undefined;
	}
}

interface LaunchSiteParams extends LaunchParams {
	siteName?: string;
	// The user arrived straight from keeping an anonymous preview in the claim-preview flow.
	isJustClaimed: boolean;
}

function useLaunchParams(): LaunchSiteParams {
	const query = useQuery();
	const siteSlug = query.get( 'siteSlug' ) ?? '';
	const site = useSelect(
		( select ) =>
			siteSlug ? ( select( SITE_STORE ) as SiteSelect ).getSite( siteSlug ) : undefined,
		[ siteSlug ]
	);

	return {
		siteSlug,
		siteUrl: site?.URL,
		siteName: site?.name,
		backTo: query.get( 'back_to' ),
		redirectTo: query.get( 'redirect_to' ),
		ref: query.get( 'ref' ),
		coupon: query.get( 'coupon' ),
		dashboard: query.get( 'dashboard' ),
		checkoutSource: query.get( 'checkout_source' ),
		hideFreePlan: query.get( 'hide_free_plan' ) === '1',
		isJustClaimed: query.get( 'claimed' ) === '1',
	};
}

/**
 * Tells a user who has just kept a preview that it is theirs. The notice's ID keeps it to one.
 */
function useClaimedNotice( { isJustClaimed, siteSlug, siteName }: LaunchSiteParams ) {
	const reduxDispatch = useReduxDispatch();

	useEffect( () => {
		if ( ! isJustClaimed || ! siteSlug ) {
			return;
		}

		reduxDispatch(
			successNotice(
				sprintf(
					/* translators: %s: the site's name, or its address when it has none. */
					__( '%s is now in your account. It stays private until you launch.' ),
					siteName || siteSlug
				),
				{ id: 'launch-site-claimed', duration: 8000, isPersistent: true }
			)
		);
	}, [ isJustClaimed, siteName, siteSlug, reduxDispatch ] );
}

/**
 * The site being launched, when it's an unpaid preview: WordPress.com lists those apart, each with
 * the address that gets past Coming Soon.
 */
function usePreviewSite() {
	const siteSlug = useQuery().get( 'siteSlug' ) ?? '';
	const siteId = useSelect(
		( select ) =>
			siteSlug ? ( select( SITE_STORE ) as SiteSelect ).getSite( siteSlug )?.ID : undefined,
		[ siteSlug ]
	);
	const { data } = useApiQuery( { ...wowFunnelPendingQuery(), enabled: !! siteId } );

	return siteId
		? data?.preview_sites?.find( ( preview ) => preview.blog_id === siteId )
		: undefined;
}

const launchSiteFlow: FlowV2< typeof initialize > = {
	name: LAUNCH_SITE_FLOW,
	title: __( 'Launch your site' ),
	// Records `calypso_signup_start`, as legacy signup did for this flow.
	isSignupFlow: true,
	__experimentalUseBuiltinAuth: false,
	initialize,

	useLoginParams() {
		return { customLoginPath: '/log-in' };
	},

	useSideEffect( currentStepSlug ) {
		const { resetOnboardStore, setSiteUrl } = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const launchParams = useLaunchParams();
		const { siteSlug, siteUrl } = launchParams;

		useQueryProductsList();
		useClaimedNotice( launchParams );

		// Only at the flow root: a mid-flow refresh must keep the user's selections.
		useEffect( () => {
			if ( ! currentStepSlug ) {
				resetOnboardStore();
				clearStepPersistedState( LAUNCH_SITE_FLOW );
				clearSignupDestinationCookie();
				clearSignupCompleteFlowName();
				clearSignupCompleteSlug();
				clearSignupCompleteSiteID();
			}
		}, [ currentStepSlug, resetOnboardStore ] );

		// The plans step names this address as the one a paid domain redirects to on the Free plan.
		// Legacy signup took it from the site, not from the domain picked.
		useEffect( () => {
			if ( ! currentStepSlug || ! siteSlug ) {
				return;
			}

			const siteHostname = getHostname( siteUrl ?? `https://${ siteSlug }` );

			if ( siteHostname ) {
				setSiteUrl( siteHostname );
			}
		}, [ currentStepSlug, siteSlug, siteUrl, setSiteUrl ] );
	},

	useStepsProps() {
		const launchParams = useLaunchParams();
		const previewSite = usePreviewSite();
		const isPlansFirstStep = ! getStepSlugs( this ).includes( STEPS.DOMAIN_SEARCH.slug );
		// The step ignores `hideFreePlan` when Free is de-emphasized, and offers it as a link in the
		// subheader instead.
		const { hideFreePlan, isJustClaimed } = launchParams;

		return {
			[ STEPS.UNIFIED_PLANS.slug ]: {
				isInSignup: true,
				isLaunchPage: true,
				isCustomDomainAllowedOnFreePlan: true,
				deemphasizeFreePlan: ! hideFreePlan,
				...( hideFreePlan && { hideFreePlan } ),
				// A preview can be looked around without a plan, so it can leave the plans for now.
				...( previewSite && { skippable: true } ),
				// Someone who has just kept a preview hasn't decided to launch it yet.
				...( previewSite && isJustClaimed && { skipLabel: __( 'I’ll launch later' ) } ),
				...( isPlansFirstStep && {
					wrapperProps: {
						goBack: () => browserLocation.assign( getLaunchReturnUrl( launchParams ) ),
					},
				} ),
			},
		};
	},

	useStepNavigation( currentStepSlug, navigate ) {
		const launchParams = useLaunchParams();
		const previewSite = usePreviewSite();
		const stepSlugs = getStepSlugs( this );
		const productsList = useSelector( getProductsList );
		const { getDomainCartItem, getDomainCartItems, getPlanCartItem, getProductCartItems } =
			useSelect(
				( select ) => ( {
					getDomainCartItem: ( select( ONBOARD_STORE ) as OnboardSelect ).getDomainCartItem,
					getDomainCartItems: ( select( ONBOARD_STORE ) as OnboardSelect ).getDomainCartItems,
					getPlanCartItem: ( select( ONBOARD_STORE ) as OnboardSelect ).getPlanCartItem,
					getProductCartItems: ( select( ONBOARD_STORE ) as OnboardSelect ).getProductCartItems,
				} ),
				[]
			);
		const {
			setDomainCartItem,
			setDomainCartItems,
			setPendingAction,
			setPlanCartItem,
			setProductCartItems,
			setProgressTitle,
			setSignupDomainOrigin,
		} = useDispatch( ONBOARD_STORE ) as OnboardActions;
		const siteId = useSelect(
			( select ) =>
				launchParams.siteSlug
					? ( select( SITE_STORE ) as SiteSelect ).getSite( launchParams.siteSlug )?.ID
					: undefined,
			[ launchParams.siteSlug ]
		);

		// The processing step runs the launch and submits its result.
		const launch = () => {
			setProgressTitle( __( 'Your site will be live shortly.' ) );
			setPendingAction( async () => {
				if ( ! siteId ) {
					throw new Error( 'Unknown site' );
				}

				// WordPress.com refuses to launch a preview site nobody has bought: buying its plan at
				// checkout launches it, so with a plan in the cart the flow goes on to checkout. Without
				// one, such as Free picked, the refusal stands, and the plans are offered again.
				const launched = await launchSite( siteId ).then(
					() => true,
					( error ) => {
						const isBuyingPlan =
							stepSlugs.includes( STEPS.UNIFIED_PLANS.slug ) && !! getPlanCartItem();
						if ( error?.error !== 'preview_site_unpaid' || ! isBuyingPlan ) {
							throw error;
						}
						return false;
					}
				);

				return { siteSlug: launchParams.siteSlug, launched };
			} );

			return navigate( STEPS.PROCESSING.slug );
		};

		const goPastDomains = () => {
			return stepSlugs.includes( STEPS.UNIFIED_PLANS.slug )
				? navigate( STEPS.UNIFIED_PLANS.slug )
				: launch();
		};

		const addPrivacyIfSupported = ( item: MinimalRequestCartProduct ) =>
			supportsPrivacyProtectionPurchase( item.product_slug, Object.values( productsList ?? {} ) )
				? updatePrivacyForDomain( item, true )
				: item;

		const getDomainItems = () => {
			const domainCartItems = getDomainCartItems() ?? [];
			// Only the single domain item survives a refresh.
			const domainCartItem = getDomainCartItem();

			return domainCartItems.length > 0 || ! domainCartItem ? domainCartItems : [ domainCartItem ];
		};

		// The onboarding store is shared with other flows and survives a visit that skips this flow's
		// root, so only pick up what this flow's own steps could have chosen.
		const getLaunchDomainItems = () =>
			stepSlugs.includes( STEPS.DOMAIN_SEARCH.slug ) ? getDomainItems() : [];

		// Checkout reads `source` from its URL only for the products its URL names, and the launch
		// flow fills the cart before it gets there, so the attribution travels on each item instead.
		const withCheckoutSource = ( item: MinimalRequestCartProduct ) =>
			launchParams.checkoutSource
				? { ...item, extra: { ...item.extra, source: launchParams.checkoutSource } }
				: item;

		const getLaunchCartItems = () => {
			const domainItems = getLaunchDomainItems();
			const hasPlansStep = stepSlugs.includes( STEPS.UNIFIED_PLANS.slug );
			const planCartItem = hasPlansStep ? getPlanCartItem() : null;
			const productCartItems = hasPlansStep ? ( getProductCartItems() ?? [] ) : [];

			return [
				...domainItems.map( addPrivacyIfSupported ),
				...( planCartItem ? [ planCartItem ] : [] ),
				...productCartItems,
			].map( withCheckoutSource );
		};

		// The site is already live, so nothing here may keep the user from moving on.
		const finishLaunch = async ( launched: boolean ) => {
			const launchDestination = getLaunchDestination( launchParams );
			let cartItems: MinimalRequestCartProduct[] | null;
			let mappingDomain: string | null = null;

			try {
				cartItems = getLaunchCartItems();
				mappingDomain = getSingleMappingDomain( getLaunchDomainItems() );
			} catch {
				// Unknown contents: let checkout show whatever the cart already holds.
				cartItems = null;
			}

			if ( cartItems?.length === 0 ) {
				return browserLocation.replace( launchDestination );
			}

			try {
				if ( cartItems ) {
					await addProductsToCart( launchParams.siteSlug, LAUNCH_SITE_FLOW, cartItems, {
						cartKey: siteId,
					} );
				}
			} catch {
				// Checkout opens on whatever made it into the cart.
			}

			// A connected domain still has to be pointed at the site once it is paid for, but only
			// send the user to its setup when the connection really is in the cart.
			const connectedDomain =
				mappingDomain && siteId ? await findMappingInCart( siteId, mappingDomain ) : null;
			const destination = connectedDomain
				? buildDashboardLink( 'dotcom', `/domains/${ connectedDomain }/domain-connection-setup` )
				: launchDestination;

			// Checkout reads these to send the user on once they have paid. A later checkout without a
			// `redirect_to` falls back to the cookie, and paying clears it only when it matches the
			// destination. The connection setup needs no fallback, so drop the cookie rather than leave
			// one behind for a later purchase to land on.
			if ( connectedDomain ) {
				clearSignupDestinationCookie();
			} else {
				persistSignupDestination( launchDestination );
			}
			setSignupCompleteSlug( launchParams.siteSlug );
			setSignupCompleteFlowName( LAUNCH_SITE_FLOW );

			return browserLocation.replace(
				getLaunchCheckoutUrl( launchParams, destination, { launched } )
			);
		};

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;

			switch ( slug ) {
				case STEPS.DOMAIN_SEARCH.slug: {
					if ( providedDependencies?.navigateToUseMyDomain ) {
						const useMyDomainURL = addQueryArgs( STEPS.USE_MY_DOMAIN.slug, {
							...getQueryArgs( window.location.href ),
							step: 'domain-input',
							...( providedDependencies.lastQuery !== undefined && {
								initialQuery: providedDependencies.lastQuery,
							} ),
						} );

						return navigate( useMyDomainURL as typeof currentStepSlug );
					}

					setDomainCartItem( providedDependencies?.domainItem );
					setDomainCartItems( providedDependencies?.domainCart ?? [] );
					setSignupDomainOrigin( providedDependencies?.signupDomainOrigin );

					return goPastDomains();
				}

				case STEPS.USE_MY_DOMAIN.slug: {
					const modeDestination = getUseMyDomainModeDestination( providedDependencies );
					if ( modeDestination ) {
						return navigate(
							modeDestination.destination as typeof currentStepSlug,
							undefined,
							modeDestination.replace
						);
					}

					setSignupDomainOrigin( SIGNUP_DOMAIN_ORIGIN.USE_YOUR_DOMAIN );

					// Without a domain to buy, drop any picked earlier in the domain search.
					const domainCartItem =
						providedDependencies && 'domainCartItem' in providedDependencies
							? providedDependencies.domainCartItem
							: undefined;

					setDomainCartItem( domainCartItem );
					setDomainCartItems( domainCartItem ? [ domainCartItem ] : [] );

					return goPastDomains();
				}

				case STEPS.UNIFIED_PLANS.slug: {
					// Skipping leaves the preview unlaunched, so it goes back to the preview itself, or to its
					// Overview until its first build gives it a share link. A preview just kept is the user's
					// own site now, so they go to its Overview.
					if ( providedDependencies?.action === 'skip_plan' ) {
						const overviewUrl = buildDashboardLink( 'dotcom', `/sites/${ launchParams.siteSlug }` );

						return browserLocation.assign(
							launchParams.isJustClaimed ? overviewUrl : previewSite?.share_url || overviewUrl
						);
					}

					const [ planCartItem, ...productCartItems ] = providedDependencies?.cartItems ?? [];

					setPlanCartItem( planCartItem ?? null );
					// Storage add-ons picked alongside the plan.
					setProductCartItems( productCartItems );

					return launch();
				}

				case STEPS.SITE_LAUNCH.slug:
					return launch();

				case STEPS.PROCESSING.slug: {
					if ( providedDependencies?.processingResult === ProcessingResult.FAILURE ) {
						// A preview nobody has bought launches only with a paid plan, so offer those.
						const { error } = ( select( SITE_STORE ) as SiteSelect ).getSiteSetupError() ?? {};

						if (
							error === 'preview_site_unpaid' &&
							stepSlugs.includes( STEPS.UNIFIED_PLANS.slug )
						) {
							return navigate(
								addQueryArgs( STEPS.UNIFIED_PLANS.slug, {
									...getQueryArgs( window.location.href ),
									hide_free_plan: 1,
								} ) as typeof currentStepSlug
							);
						}

						return navigate( STEPS.ERROR.slug );
					}

					// Nothing was queued: the page was opened at this step or refreshed on it. Start over,
					// so the site launches only once the user has asked for it.
					if ( providedDependencies?.processingResult === ProcessingResult.NO_ACTION ) {
						return navigate(
							( stepSlugs[ 0 ] ?? STEPS.DOMAIN_SEARCH.slug ) as typeof currentStepSlug,
							undefined,
							true
						);
					}

					const isLaunchRefused =
						providedDependencies?.processingResult === ProcessingResult.SUCCESS &&
						providedDependencies.launched === false;

					return finishLaunch( ! isLaunchRefused );
				}
			}
		};

		// Explicit rather than `history.back()`, so Back works the same when the user lands on a
		// use-my-domain screen directly or after a refresh.
		const goBack = () => {
			switch ( currentStepSlug ) {
				case STEPS.USE_MY_DOMAIN.slug: {
					const mode = getQueryArgs( window.location.href ).step;

					if ( mode === useMyDomainInputMode.transferOrConnect ) {
						return navigate(
							addQueryArgs( STEPS.USE_MY_DOMAIN.slug, {
								step: useMyDomainInputMode.domainInput,
							} ) as typeof currentStepSlug
						);
					}

					if ( mode && mode !== useMyDomainInputMode.domainInput ) {
						return navigate(
							addQueryArgs( STEPS.USE_MY_DOMAIN.slug, {
								step: useMyDomainInputMode.transferOrConnect,
							} ) as typeof currentStepSlug
						);
					}

					return navigate( STEPS.DOMAIN_SEARCH.slug );
				}

				case STEPS.UNIFIED_PLANS.slug:
					return navigate( STEPS.DOMAIN_SEARCH.slug );
			}
		};

		return { submit, goBack };
	},
};

export default launchSiteFlow;
