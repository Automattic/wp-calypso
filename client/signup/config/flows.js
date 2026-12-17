import { isBusiness, isPersonal, isPremium } from '@automattic/calypso-products';
import {
	determineUrlType,
	getUrlParts,
	isAllowedRedirectUrl,
	URL_TYPE,
} from '@automattic/calypso-url';
import {
	PERSONAL_THEME,
	PREMIUM_THEME,
	DOT_ORG_THEME,
	BUNDLED_THEME,
	MARKETPLACE_THEME,
} from '@automattic/design-picker';
import {
	DOMAIN_FOR_GRAVATAR_FLOW,
	isDomainForGravatarFlow,
	ONBOARDING_FLOW,
} from '@automattic/onboarding';
import { isURL } from '@wordpress/url';
import { getDashboardFromQuery } from 'calypso/dashboard/app/routing';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { SITE_SELECTED_REF } from 'calypso/landing/stepper/constants';
import { getOnboardingPostCheckoutDestination } from 'calypso/landing/stepper/declarative-flow/helpers/get-onboarding-post-checkout-destination';
import { withLocale } from 'calypso/landing/stepper/declarative-flow/helpers/with-locale';
import { getPlanCartItem } from 'calypso/lib/cart-values/cart-items';
import { getQueryArgs } from 'calypso/lib/query-args';
import { getSafeUrl } from 'calypso/lib/site-launch/destination';
import { addQueryArgs, pathToUrl } from 'calypso/lib/url';
import { createDirectInstallToken } from 'calypso/my-sites/marketplace/pages/marketplace-product-install/direct-install-token';
import { generateFlows } from 'calypso/signup/config/flows-pure';
import stepConfig from './steps';

function getCheckoutUrl( dependencies, localeSlug, flowName, destination ) {
	const checkoutURL = `/checkout/${ dependencies.siteSlug }`;

	const isDomainOnly = [ 'domain', DOMAIN_FOR_GRAVATAR_FLOW ].includes( flowName );
	const isGravatarDomain = isDomainForGravatarFlow( flowName );
	const queryArgs = getQueryArgs() ?? {};

	// with-plugin: point "back" at the plans grid (params from the dependency store — the URL query
	// is empty by now), not the post-purchase destination which can't render pre-purchase. The flow
	// skips the domains step on this re-entry (see controller.js) so it reuses the created site.
	let backDestination = destination;
	if ( flowName === 'with-plugin' ) {
		const { pluginParameter, pluginBillingPeriod } = dependencies;
		backDestination = addQueryArgs(
			{
				...( pluginParameter && { plugin: pluginParameter } ),
				// billing_period is a required query dependency of this flow, so always include it
				// (empty for free plugins) — otherwise the flow controller rejects the URL.
				billing_period: pluginBillingPeriod ?? '',
				// Default the grid to the plugin's billing interval.
				...( pluginBillingPeriod && {
					intervalType: pluginBillingPeriod === 'MONTHLY' ? 'monthly' : 'yearly',
				} ),
			},
			`/start/with-plugin/plans-with-plugin${ localeSlug ? `/${ localeSlug }` : '' }`
		);
	} else if ( flowName === 'site-selected' ) {
		// site-selected: its destination is the post-checkout step, which would treat leaving
		// checkout as a purchase, so land on My Home instead.
		backDestination = getSignupDestination( { ...dependencies, localeSlug, flowName } );
	}

	// checkoutBackUrl is required to be a complete URL, and will be further sanitized within the checkout package.
	// Due to historical reason, `destination` can be either a path or a complete URL.
	// Thus, if it is determined as not an URL, we assume it as a path here. We can surely make it more comprehensive,
	// but the required effort and computation cost might outweigh the gain.
	//
	// TODO:
	// the domain only flow has special rule. Ideally they should also be configurable in flows-pure.
	const checkoutBackUrl = isURL( backDestination )
		? backDestination
		: pathToUrl( isDomainOnly ? `/start/${ flowName }/domain-only` : backDestination );

	const dashboard = getDashboardFromQuery();

	return addQueryArgs(
		{
			signup: 1,
			ref: queryArgs.ref,
			...( dependencies.coupon && { coupon: dependencies.coupon } ),
			...( isDomainOnly && { isDomainOnly: 1 } ),
			...( isGravatarDomain && { isGravatarDomain: 1 } ),
			checkoutBackUrl: addQueryArgs( { skippedCheckout: 1 }, checkoutBackUrl ),
			// Pass the final destination as redirect_to so checkout knows where to go after completion
			...( destination && { redirect_to: destination } ),
			...( dashboard && { dashboard } ),
		},
		checkoutURL
	);
}

function dependenciesContainCartItem( dependencies ) {
	// @TODO: cartItem is now deprecated. Remove dependencies.cartItem and
	// dependencies.domainItem once all steps and flows have been updated to use cartItems
	return dependencies.cartItem || dependencies.domainItem || dependencies.cartItems;
}

// WordPress.com and the first-party sites that send people to `/start/account`.
const ACCOUNT_REDIRECT_HOSTS = [
	'wordpress.com',
	'gravatar.com',
	'akismet.com',
	'wordads.co',
	'woocommerce.com',
	'agencies.automattic.com',
];

// The login endpoint approved this redirect with `wp_validate_redirect()`, which allows WordPress.com,
// Automattic sites and every site WordPress.com hosts, custom domains included, not only the user's
// own sites. Only the scheme is checked here.
function getServerApprovedRedirect( redirect ) {
	if ( determineUrlType( redirect ) !== URL_TYPE.ABSOLUTE ) {
		return getSafeUrl( redirect );
	}

	const { protocol } = getUrlParts( redirect );
	return protocol === 'https:' || protocol === 'http:' ? redirect : null;
}

function getRedirectDestination( dependencies ) {
	try {
		const oauth2Redirect = dependencies.oauth2_redirect && new URL( dependencies.oauth2_redirect );
		if (
			oauth2Redirect &&
			oauth2Redirect.protocol === 'https:' &&
			oauth2Redirect.host === 'public-api.wordpress.com'
		) {
			return dependencies.oauth2_redirect;
		} else if ( dependencies.sanitizedRedirect ) {
			return getServerApprovedRedirect( dependencies.sanitizedRedirect ) ?? '/';
		} else if ( dependencies.redirect ) {
			if (
				isAllowedRedirectUrl( dependencies.redirect, ACCOUNT_REDIRECT_HOSTS, [
					/\.wordpress\.com$/,
				] )
			) {
				return dependencies.redirect;
			}

			return getSafeUrl( dependencies.redirect ) ?? '/';
		}
	} catch {
		return '/';
	}

	return '/';
}

// No legitimate link sends these flows to another host, so only WordPress.com, the new site and
// same-origin paths are followed.
function getSafeRedirectTo( redirectTo, siteSlug ) {
	if ( ! redirectTo ) {
		return null;
	}

	const siteHost = siteSlug?.split( '::' )[ 0 ];
	const allowedHosts = [ 'wordpress.com', ...( siteHost ? [ siteHost ] : [] ) ];

	if ( isAllowedRedirectUrl( redirectTo, allowedHosts, [ /\.wordpress\.com$/ ] ) ) {
		return redirectTo;
	}

	return getSafeUrl( redirectTo );
}

function getSignupDestination( { siteSlug, redirect_to, localeSlug, flowName } ) {
	const safeRedirectTo = getSafeRedirectTo( redirect_to, siteSlug );
	if ( safeRedirectTo ) {
		return safeRedirectTo;
	}

	if ( 'no-site' === siteSlug ) {
		return '/home';
	}

	const [ redirectTo ] = getOnboardingPostCheckoutDestination( {
		flowName,
		locale: localeSlug,
		siteSlug,
	} );

	return redirectTo;
}

/**
 * A site that already exists (e.g. a domain-only site turned into a full one) lands on the same
 * post-checkout step as the onboarding flow once it buys a plan that can include Big Sky, so it
 * gets the setup-your-site-ai chooser. Other plans, such as Commerce with its Atomic transfer,
 * go straight to My Home.
 * @param {Object} dependencies the signup dependency store
 * @param {string} localeSlug the signup locale
 * @returns {string} the URL to land on after checkout
 */
function getSiteSelectedDestination( dependencies, localeSlug ) {
	const { siteSlug, redirect_to, cartItems } = dependencies;
	const planCartItem = getPlanCartItem( cartItems );

	const canIncludeBigSky =
		!! planCartItem &&
		( isPersonal( planCartItem ) || isPremium( planCartItem ) || isBusiness( planCartItem ) );

	if ( getSafeRedirectTo( redirect_to, siteSlug ) || ! siteSlug || ! canIncludeBigSky ) {
		return getSignupDestination( dependencies );
	}

	return addQueryArgs(
		{ siteSlug, ref: SITE_SELECTED_REF },
		withLocale( `/setup/${ ONBOARDING_FLOW }/post-checkout-onboarding`, localeSlug )
	);
}

function getDomainSignupFlowDestination( { designType, siteSlug, flowName } ) {
	const dashboardType = new URLSearchParams( window.location.search ).get( 'dashboard' );

	// For Gravatar domain purchases, redirect back to Gravatar
	if ( isDomainForGravatarFlow( flowName ) ) {
		return 'https://gravatar.com/profile/?modal=account-settings&path=profile-url';
	}

	// This designType represents a new site.
	if ( designType === 'page' ) {
		if ( dashboardType ) {
			return dashboardLink( `/sites/${ siteSlug }/domains` );
		}

		return `/home/${ siteSlug }`;
	} else if ( designType === 'existing-site' ) {
		if ( dashboardType ) {
			return dashboardLink( `/sites/${ siteSlug }/domains` );
		}

		// Redirection URL handled by the checkout controller
		return '';
	}

	// Redirection URL handled by the checkout controller
	return '';
}

function getEmailSignupFlowDestination( { siteId, siteSlug } ) {
	return addQueryArgs(
		{ siteId },
		`/checkout/thank-you/features/email-license/${ siteSlug }/:receiptId`
	);
}

function getWithThemeDestination( {
	siteSlug,
	themeParameter,
	styleVariation,
	themeType,
	cartItems,
} ) {
	if (
		! cartItems &&
		[ DOT_ORG_THEME, PERSONAL_THEME, PREMIUM_THEME, MARKETPLACE_THEME, BUNDLED_THEME ].includes(
			themeType
		)
	) {
		return `/setup/site-setup/design-setup?siteSlug=${ siteSlug }`;
	}

	if ( DOT_ORG_THEME === themeType ) {
		return `/marketplace/theme/${ themeParameter }/install/${ siteSlug }`;
	}

	const style = styleVariation ? `&styleVariation=${ styleVariation }` : '';

	if ( [ MARKETPLACE_THEME, PERSONAL_THEME, PREMIUM_THEME, BUNDLED_THEME ].includes( themeType ) ) {
		return `/marketplace/thank-you/${ siteSlug }?onboarding=&themes=${ themeParameter }${ style }`;
	}

	return `/setup/site-setup/design-setup?siteSlug=${ siteSlug }&theme=${ themeParameter }${ style }`;
}

function getWithPluginDestination( { siteSlug, pluginParameter, pluginBillingPeriod } ) {
	// send to the thank you page when find a billing period (marketplace)
	if ( pluginBillingPeriod ) {
		return `/marketplace/thank-you/${ siteSlug }?plugins=${ pluginParameter }`;
	}

	// Otherwise send to the installation page. The in-memory purchase-flow handoff it normally relies
	// on doesn't survive this redirect out of signup, so pass a single-use token (directInstall) that
	// this tab stored. The page consumes it and starts the transfer/install itself.
	const token = createDirectInstallToken();
	return `/marketplace/plugin/${ pluginParameter }/install/${ siteSlug }?directInstall=${ token }`;
}

function getEditorDestination( dependencies ) {
	return `/page/${ dependencies.siteSlug }/home`;
}

function getDIFMSignupDestination( { siteId } ) {
	return addQueryArgs( { siteId }, '/start/site-content-collection' );
}

function getDIFMSiteContentCollectionDestination( { siteSlug } ) {
	return `/home/${ siteSlug }`;
}

function getHostingFlowDestination( { stepperHostingFlow } ) {
	return `/setup/${ stepperHostingFlow }`;
}

const flows = generateFlows( {
	getRedirectDestination,
	getSignupDestination,
	getSiteSelectedDestination,
	getDomainSignupFlowDestination,
	getEmailSignupFlowDestination,
	getWithThemeDestination,
	getWithPluginDestination,
	getEditorDestination,
	getDIFMSignupDestination,
	getDIFMSiteContentCollectionDestination,
	getHostingFlowDestination,
} );

function removeUserStepFromFlow( flow ) {
	if ( ! flow ) {
		return;
	}

	return {
		...flow,
		steps: flow.steps.filter( ( stepName ) => ! stepConfig[ stepName ].providesToken ),
	};
}

function filterDestination( destination, dependencies, flowName, localeSlug ) {
	// Check for site slug before heading to checkout.
	// Sometimes, previous visits to the signup flow will have cart items leftovers.
	// In this case, redirecting to checkout would be incorrect, and it would redirect to /checkout/undefined.
	// If a flow wants us to go to checkout, it will have `siteSlug` set.
	if ( ! dependencies.siteSlug ) {
		return destination;
	}

	if ( dependenciesContainCartItem( dependencies ) ) {
		return getCheckoutUrl( dependencies, localeSlug, flowName, destination );
	}

	return destination;
}

function getDefaultFlowName() {
	return 'onboarding';
}

const Flows = {
	filterDestination,

	defaultFlowName: getDefaultFlowName(),
	excludedSteps: [],

	/**
	 * Get certain flow from the flows configuration.
	 *
	 * The returned flow is modified according to several filters.
	 * @typedef {import('../types').Flow} Flow
	 * @param {string} flowName The name of the flow to return
	 * @param {boolean} isUserLoggedIn Whether the user is logged in
	 * @returns {Flow} A flow object
	 */
	getFlow( flowName, isUserLoggedIn ) {
		let flow = Flows.getFlows()[ flowName ];

		// if the flow couldn't be found, return early
		if ( ! flow ) {
			return flow;
		}

		if ( isUserLoggedIn ) {
			const isUserStepOnly = flow.steps.length === 1 && stepConfig[ flow.steps[ 0 ] ].providesToken;

			// Remove the user step unless it is the only step in the whole flow, e.g., `/start/account`
			if ( ! isUserStepOnly ) {
				flow = removeUserStepFromFlow( flow );
			}
		}

		return Flows.filterExcludedSteps( flow );
	},

	getNextStepNameInFlow( flowName, currentStepName = '' ) {
		const flow = Flows.getFlows()[ flowName ];

		if ( ! flow ) {
			return false;
		}
		const flowSteps = flow.steps;
		const currentStepIndex = flowSteps.indexOf( currentStepName );
		const nextIndex = currentStepIndex + 1;
		const nextStepName = flowSteps?.[ nextIndex ];

		return nextStepName;
	},

	/**
	 * Make `getFlow()` call to exclude the given steps.
	 * The main usage at the moment is to serve as a quick solution to remove steps that have been pre-fulfilled
	 * without explicit user inputs, e.g. query arguments.
	 * @param {string} step Name of the step to be excluded.
	 */
	excludeStep( step ) {
		step && Flows.excludedSteps.indexOf( step ) === -1 && Flows.excludedSteps.push( step );
	},

	excludeSteps( steps ) {
		steps.forEach( ( step ) => Flows.excludeStep( step ) );
	},

	filterExcludedSteps( flow ) {
		if ( ! flow ) {
			return;
		}

		return {
			...flow,
			steps: flow.steps.filter( ( stepName ) => ! Flows.excludedSteps.includes( stepName ) ),
		};
	},

	resetExcludedSteps() {
		Flows.excludedSteps = [];
	},

	resetExcludedStep( stepName ) {
		const index = Flows.excludedSteps.indexOf( stepName );

		if ( index > -1 ) {
			Flows.excludedSteps.splice( index, 1 );
		}
	},

	getFlows() {
		return flows;
	},
};

export default Flows;
