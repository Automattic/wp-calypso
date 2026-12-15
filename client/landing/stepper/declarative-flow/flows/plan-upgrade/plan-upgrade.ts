import { wowFunnelPendingQuery } from '@automattic/api-queries';
import { isWooHostedPlan } from '@automattic/calypso-products';
import { browserLocation, isAllowedRedirectUrl } from '@automattic/calypso-url';
import { useLocale } from '@automattic/i18n-utils';
import { PLAN_UPGRADE_FLOW } from '@automattic/onboarding';
import { encodeProductForUrl } from '@automattic/wpcom-checkout';
import { useQuery as useApiQuery } from '@tanstack/react-query';
import { resolveSelect } from '@wordpress/data';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { formatDate } from 'calypso/dashboard/utils/datetime';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { FlowV2, SubmitHandler } from 'calypso/landing/stepper/declarative-flow/internals/types';
import { useQuery } from 'calypso/landing/stepper/hooks/use-query';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { SITE_STORE } from 'calypso/landing/stepper/stores';
import { getCurrentQueryParams } from 'calypso/landing/stepper/utils/get-current-query-params';
import { stepsWithRequiredLogin } from 'calypso/landing/stepper/utils/steps-with-required-login';
import { goToLandingPage } from 'calypso/lib/landing-page';
import { getSafeUrl } from 'calypso/lib/site-launch/destination';
import { isExternal } from 'calypso/lib/url';
import { clearSignupDestinationCookie } from 'calypso/signup/storageUtils';
import type { Store } from 'redux';

const BASE_STEPS = [ STEPS.UNIFIED_PLANS ];

/**
 * Checks if the user has access to upgrade plans for the given site
 */
async function checkUserHasAccess(): Promise< boolean > {
	// Get site slug or ID from query params
	const queryParams = getCurrentQueryParams();
	const siteSlugFromQuery = queryParams.get( 'siteSlug' );
	const siteIdFromQuery = queryParams.get( 'siteId' );

	const siteIdOrSlug = siteSlugFromQuery || siteIdFromQuery;

	if ( ! siteIdOrSlug ) {
		return false;
	}

	try {
		const site = await resolveSelect( SITE_STORE ).getSite( siteIdOrSlug );

		if ( ! site ) {
			return false;
		}

		// Check if user can manage the site using the capabilities from the site object
		return site.capabilities?.manage_options === true;
	} catch ( error ) {
		return false;
	}
}

async function initialize( reduxStore: Store ) {
	const hasAccess = await checkUserHasAccess();

	if ( ! hasAccess ) {
		goToLandingPage( reduxStore, ( destination ) => browserLocation.assign( destination ) );
		return false;
	}

	return stepsWithRequiredLogin( BASE_STEPS );
}

const planUpgradeFlow: FlowV2< typeof initialize > = {
	name: PLAN_UPGRADE_FLOW,
	title: __( 'Upgrade plan' ),
	isSignupFlow: false,
	__experimentalUseSessions: true,
	__experimentalUseBuiltinAuth: true,
	initialize,

	useStepsProps() {
		const query = useQuery();
		const selectedFeature = query.get( 'feature' ) ?? undefined;
		const backTo = query.get( 'back_to' ) ?? query.get( 'cancel_to' ) ?? undefined;
		const siteHostname = query.get( 'siteSlug' )?.split( '::' )[ 0 ];
		const site = useSite();
		// Woo Hosted stores can only move between Woo Hosted plans, which come monthly and yearly.
		const isWooHosted = isWooHostedPlan( site?.plan?.product_slug ?? '' );
		const locale = useLocale();

		// Only an Atomic site on the Free plan can be an unbought preview, as the Dashboard asks.
		const couldBePreview =
			!! ( site?.is_wpcom_atomic || site?.options?.is_wpcom_atomic ) && !! site?.plan?.is_free;
		const { data: pending } = useApiQuery( {
			...wowFunnelPendingQuery(),
			enabled: couldBePreview,
		} );
		const preview = couldBePreview
			? pending?.preview_sites?.find( ( { blog_id } ) => blog_id === site?.ID )
			: undefined;

		// The site's own host, such as its wp-admin, is safe: initialize() only runs for sites the user manages.
		const isSiteBackTo =
			!! backTo && !! siteHostname && isAllowedRedirectUrl( backTo, [ siteHostname ] );
		const safeBackTo =
			backTo && ( ! isExternal( backTo ) || getSafeUrl( backTo ) || isSiteBackTo )
				? backTo
				: ( isWooHosted && site?.options?.admin_url ) || dashboardLink( '/sites' );

		return {
			[ STEPS.UNIFIED_PLANS.slug ]: {
				// Note that this step uses this flow name to select the `plans-upgrade` intent.

				// This flag enables upgrade-specific behavior in PlansFeaturesMain
				isStepperUpgradeFlow: true,

				// This is NOT a signup flow - use logged-in behavior for current plans
				isInSignup: false,

				// Pass the feature parameter for feature-based plan filtering
				selectedFeature,

				hideFreePlan: query.get( 'hide_free_plan' ) === '1',
				hideEnterprisePlan: query.get( 'hide_enterprise_plan' ) === '1',

				...( isWooHosted && {
					intent: 'plans-woo-hosted',
					displayedIntervals: [ 'monthly', 'yearly' ],
				} ),

				...( preview && {
					headerText: sprintf(
						/* translators: %s: the site's name, e.g. "Harbor Oven" */
						__( 'Choose a plan to keep %s' ),
						decodeEntities( site?.name ?? '' ).trim() || preview.site_slug
					),
					subHeaderText: sprintf(
						/* translators: %s: the date the preview site is deleted, e.g. "January 13, 2027" */
						__( 'Without a plan, it is deleted on %s.' ),
						formatDate( new Date( preview.expires_at * 1000 ), locale, { dateStyle: 'long' } )
					),
				} ),

				// Provide a custom back handler that goes to back_to or /sites
				wrapperProps: {
					goBack: () => {
						browserLocation.assign( safeBackTo );
					},
				},
			},
		};
	},

	useStepNavigation() {
		const query = useQuery();
		const siteSlug = query.get( 'siteSlug' );
		const redirectTo = query.get( 'redirect_to' );
		const source = query.get( 'source' );

		const extraProducts = query.get( 'products' );

		const submit: SubmitHandler< typeof initialize > = ( submittedStep ) => {
			const { slug, providedDependencies } = submittedStep;

			switch ( slug ) {
				case STEPS.UNIFIED_PLANS.slug: {
					// User selected plan, go directly to checkout
					if ( providedDependencies?.cartItems && providedDependencies.cartItems.length > 0 ) {
						const selectedPlan = providedDependencies.cartItems[ 0 ]?.product_slug;
						if ( selectedPlan && siteSlug ) {
							const extras = extraProducts?.split( ',' ).filter( Boolean ) ?? [];
							// Checkout encodes slashes in a slug its own way; the router won't take a
							// percent-encoded one.
							const products = [ selectedPlan, ...extras ].map( encodeProductForUrl ).join( ',' );
							const checkoutUrl = `/checkout/${ encodeURIComponent( siteSlug ) }/${ products }`;
							const currentPath = window.location.href.replace( window.location.origin, '' );

							// The user can drop a product at checkout and buy the plan alone, so only a
							// plan-only cart has a destination we can name up front. Otherwise checkout derives
							// it from what was bought — but reads two things first, so clear both.
							const checkoutChoosesDestination = extras.length > 0 && ! redirectTo;

							// Signup leaves the page it meant to end on in a cookie, good for a day. This
							// purchase isn't that signup finishing.
							if ( checkoutChoosesDestination ) {
								clearSignupDestinationCookie();
							}

							// Build checkout URL with query params
							// Note: Not using goToCheckout utility because it hardcodes signup=1
							// Checkout validates redirect_to to prevent open redirects
							const finalUrl = addQueryArgs( checkoutUrl, {
								...( checkoutChoosesDestination
									? // Declines checkout's upsell, which if taken leaves it an email cart the
										// plugin can't be read from.
										{ upgrade: 1 }
									: { redirect_to: redirectTo || dashboardLink( '/sites' ) } ),
								cancel_to: currentPath,
								// Checkout records it as the purchase's source.
								...( source && { source } ),
							} );

							browserLocation.assign( finalUrl );
						}
						return;
					}

					// If no cart items, something went wrong - redirect to sites
					browserLocation.assign( dashboardLink( '/sites' ) );
					break;
				}
			}
		};

		return { submit };
	},
};

export default planUpgradeFlow;
