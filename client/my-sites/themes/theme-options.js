import {
	WPCOM_FEATURES_INSTALL_PLUGINS,
	PLAN_BUSINESS,
	PLAN_ECOMMERCE,
	PLAN_ECOMMERCE_TRIAL_MONTHLY,
	getPlan,
	TERM_ANNUALLY,
	findFirstSimilarPlanKey,
	FEATURE_INSTALL_THEMES,
	WPCOM_FEATURES_COMMUNITY_THEMES,
} from '@automattic/calypso-products';
import { mapValues, pickBy } from '@automattic/js-utils';
import { addQueryArgs } from '@wordpress/url';
import { localize } from 'i18n-calypso';
import { connect } from 'react-redux';
import { compose, bindActionCreators } from 'redux';
import { THEME_TIERS } from 'calypso/components/theme-tier/constants';
import withIsFSEActive from 'calypso/data/themes/with-is-fse-active';
import {
	getTryThemeUrl,
	localizeThemesPath,
	shouldSelectSite,
} from 'calypso/my-sites/themes/helpers';
import { getThemeActivationToken } from 'calypso/my-sites/themes/theme-activation-token';
import { getCurrentUserSiteCount, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getCustomizeUrl from 'calypso/state/selectors/get-customize-url';
import isSiteWpcomAtomic from 'calypso/state/selectors/is-site-wpcom-atomic';
import isSiteWpcomStaging from 'calypso/state/selectors/is-site-wpcom-staging';
import siteHasFeature from 'calypso/state/selectors/site-has-feature';
import {
	isJetpackSite,
	isJetpackSiteMultiSite,
	getSiteSlug,
	getSitePlanSlug,
} from 'calypso/state/sites/selectors';
import {
	activate as activateAction,
	tryAndCustomize as tryAndCustomizeAction,
	confirmDelete,
	showThemePreview as themePreview,
	recordTryThemeClick,
	addExternalManagedThemeToCart,
	livePreview as livePreviewAction,
} from 'calypso/state/themes/actions';
import {
	getJetpackUpgradeUrlIfPremiumTheme,
	getTheme,
	getThemeDemoUrl,
	getThemeDetailsUrl,
	getThemeSignupUrl,
	isPremiumThemeAvailable,
	isThemeActive,
	isThemePremium,
	doesThemeBundleSoftwareSet,
	shouldShowTryAndCustomize,
	isExternallyManagedTheme,
	isSiteEligibleForManagedExternalThemes,
	isWpcomTheme,
	getIsLivePreviewSupported,
	isWporgTheme,
	isThemeTryable,
} from 'calypso/state/themes/selectors';
import { isMarketplaceThemeSubscribed } from 'calypso/state/themes/selectors/is-marketplace-theme-subscribed';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';

/**
 * Get the plan slug to use in a checkout URL for the given site and minimum plan.
 * @param {Object} state
 * @param {number} siteId
 * @param {string} minimumPlan
 * @returns
 */
function getPlanSlugForThemes( state, siteId, minimumPlan ) {
	const currentPlanSlug = getSitePlanSlug( state, siteId );
	const requiredTerm = getPlan( currentPlanSlug )?.term || TERM_ANNUALLY;
	return findFirstSimilarPlanKey( minimumPlan, { term: requiredTerm } );
}

function getAllThemeOptions( { translate, isFSEActive } ) {
	const purchase = {
		label: translate( 'Purchase', {
			context: 'verb',
		} ),
		extendedLabel: translate( 'Purchase this design' ),
		header: translate( 'Purchase on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to purchase a theme',
		} ),
		getUrl: ( state, themeId, siteId, options ) => {
			const slug = getSiteSlug( state, siteId );
			const redirectTo = encodeURIComponent(
				addQueryArgs( `/theme/${ themeId }/${ slug }`, {
					style_variation: options?.styleVariationSlug,
					activating: getThemeActivationToken( themeId, siteId ),
				} )
			);

			const themeTier = options.themeTier;

			const tierMinimumUpsellPlan = THEME_TIERS[ themeTier?.slug ]?.minimumUpsellPlan;

			const planSlug = getPlanSlugForThemes( state, siteId, tierMinimumUpsellPlan );

			return `/checkout/${ slug }/${ planSlug }?redirect_to=${ redirectTo }`;
		},
		hideForTheme: ( state, themeId, siteId ) =>
			( isJetpackSite( state, siteId ) && ! isSiteWpcomAtomic( state, siteId ) ) || // No individual theme purchase on a JP site
			! isUserLoggedIn( state ) || // Not logged in
			! siteId ||
			! isThemePremium( state, themeId ) || // Not a premium theme
			isPremiumThemeAvailable( state, themeId, siteId ) || // Already purchased individually, or thru a plan
			doesThemeBundleSoftwareSet( state, themeId ) || // Premium themes with bundled Software Sets cannot be purchased
			isExternallyManagedTheme( state, themeId ) || // Third-party themes cannot be purchased
			isThemeActive( state, themeId, siteId ), // Already active
	};

	const subscribe = {
		label: translate( 'Subscribe', {
			context: 'verb',
		} ),
		extendedLabel: translate( 'Subscribe to this design' ),
		header: translate( 'Subscribe on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to purchase a theme',
		} ),
		action: addExternalManagedThemeToCart,
		hideForTheme: ( state, themeId, siteId ) =>
			isSiteWpcomStaging( state, siteId ) || // No individual theme purchase on a staging site
			( isJetpackSite( state, siteId ) && ! isSiteWpcomAtomic( state, siteId ) ) || // No individual theme purchase on a JP site
			! isUserLoggedIn( state ) || // Not logged in
			! siteId ||
			isMarketplaceThemeSubscribed( state, themeId, siteId ) || // Already purchased individually, or thru a plan
			doesThemeBundleSoftwareSet( state, themeId ) || // Premium themes with bundled Software Sets cannot be purchased ||
			! isExternallyManagedTheme( state, themeId ) || // We're currently only subscribing to third-party themes
			( isExternallyManagedTheme( state, themeId ) &&
				! isSiteEligibleForManagedExternalThemes( state, siteId ) ) || // User must have appropriate plan to subscribe
			isThemeActive( state, themeId, siteId ), // Already active
	};

	// Jetpack-specific plan upgrade
	const upgradePlan = {
		label: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the Jetpack plan to activate a certain theme',
		} ),
		extendedLabel: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the Jetpack plan to activate a certain theme',
		} ),
		header: translate( 'Upgrade on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to upgrade a plan',
		} ),
		getUrl: ( state, themeId, siteId, options ) =>
			getJetpackUpgradeUrlIfPremiumTheme( state, themeId, siteId, options ),
		hideForTheme: ( state, themeId, siteId ) =>
			! isJetpackSite( state, siteId ) ||
			isSiteWpcomAtomic( state, siteId ) ||
			! isUserLoggedIn( state ) ||
			! siteId ||
			! isThemePremium( state, themeId ) ||
			isExternallyManagedTheme( state, themeId ) ||
			isThemeActive( state, themeId, siteId ) ||
			isPremiumThemeAvailable( state, themeId, siteId ),
	};

	// WPCOM-specific plan upgrade for premium themes with bundled software sets
	const upgradePlanForBundledThemes = {
		label: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		extendedLabel: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		header: translate( 'Upgrade on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to upgrade a plan',
		} ),
		getUrl: ( state, themeId, siteId, options ) => {
			const { origin = 'https://wordpress.com' } =
				typeof window !== 'undefined' ? window.location : {};
			const slug = getSiteSlug( state, siteId );

			const redirectTo = encodeURIComponent(
				addQueryArgs( `${ origin }/setup/site-setup/design-setup`, {
					siteSlug: slug,
					theme: themeId,
					style_variation: options?.styleVariationSlug,
				} )
			);

			const planSlug = getPlanSlugForThemes( state, siteId, PLAN_BUSINESS );

			return `/checkout/${ slug }/${ planSlug }?redirect_to=${ redirectTo }`;
		},
		hideForTheme: ( state, themeId, siteId ) =>
			isJetpackSite( state, siteId ) ||
			isSiteWpcomAtomic( state, siteId ) ||
			! isUserLoggedIn( state ) ||
			! siteId ||
			! doesThemeBundleSoftwareSet( state, themeId ) ||
			isExternallyManagedTheme( state, themeId ) ||
			isThemeActive( state, themeId, siteId ) ||
			isPremiumThemeAvailable( state, themeId, siteId ),
	};

	// WPCOM-specific plan upgrade for community themes.
	const upgradePlanForDotOrgThemes = {
		label: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		extendedLabel: translate( 'Upgrade to activate', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		header: translate( 'Upgrade on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to upgrade a plan',
		} ),
		getUrl: ( state, themeId, siteId ) => {
			const { origin = 'https://wordpress.com' } =
				typeof window !== 'undefined' ? window.location : {};
			const slug = getSiteSlug( state, siteId );

			const redirectTo = encodeURIComponent(
				addQueryArgs( `${ origin }/theme/${ themeId }/${ slug }`, {
					activating: getThemeActivationToken( themeId, siteId ),
				} )
			);

			const currentPlanSlug = getSitePlanSlug( state, siteId );
			const isEcommerceTrialMonthly = currentPlanSlug === PLAN_ECOMMERCE_TRIAL_MONTHLY;

			const planSlug = getPlanSlugForThemes(
				state,
				siteId,
				isEcommerceTrialMonthly ? PLAN_ECOMMERCE : PLAN_BUSINESS
			);

			return `/checkout/${ slug }/${ planSlug }?redirect_to=${ redirectTo }`;
		},
		hideForTheme: ( state, themeId, siteId ) =>
			isJetpackSite( state, siteId ) ||
			( siteHasFeature( state, siteId, FEATURE_INSTALL_THEMES ) &&
				siteHasFeature( state, siteId, WPCOM_FEATURES_COMMUNITY_THEMES ) ) ||
			! isUserLoggedIn( state ) ||
			! siteId ||
			isExternallyManagedTheme( state, themeId ) ||
			isThemeActive( state, themeId, siteId ) ||
			! isWporgTheme( state, themeId ),
	};

	const upgradePlanForExternallyManagedThemes = {
		label: translate( 'Upgrade to subscribe', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		extendedLabel: translate( 'Upgrade to subscribe', {
			comment: 'label prompting user to upgrade the WordPress.com plan to activate a certain theme',
		} ),
		header: translate( 'Upgrade on:', {
			context: 'verb',
			comment: 'label for selecting a site for which to upgrade a plan',
		} ),
		action: addExternalManagedThemeToCart,
		hideForTheme: ( state, themeId, siteId ) =>
			isJetpackSite( state, siteId ) ||
			isSiteWpcomAtomic( state, siteId ) ||
			! isUserLoggedIn( state ) ||
			! siteId ||
			! isExternallyManagedTheme( state, themeId ) ||
			( isExternallyManagedTheme( state, themeId ) &&
				isSiteEligibleForManagedExternalThemes( state, siteId ) ) ||
			isThemeActive( state, themeId, siteId ) ||
			isPremiumThemeAvailable( state, themeId, siteId ),
	};

	const activate = {
		label: translate( 'Activate' ),
		extendedLabel: translate( 'Activate this design' ),
		header: translate( 'Activate on:', {
			comment: 'label for selecting a site on which to activate a theme',
		} ),
		action: activateAction,
		hideForTheme: ( state, themeId, siteId ) =>
			! isUserLoggedIn( state ) ||
			! siteId ||
			isJetpackSiteMultiSite( state, siteId ) ||
			( doesThemeBundleSoftwareSet( state, themeId ) &&
				! siteHasFeature( state, siteId, WPCOM_FEATURES_INSTALL_PLUGINS ) ) ||
			( isExternallyManagedTheme( state, themeId ) &&
				! getTheme( state, siteId, themeId ) &&
				! isMarketplaceThemeSubscribed( state, themeId, siteId ) ) ||
			isThemeActive( state, themeId, siteId ) ||
			( ! isWpcomTheme( state, themeId ) && ! isSiteWpcomAtomic( state, siteId ) ) ||
			( isThemePremium( state, themeId ) && ! isPremiumThemeAvailable( state, themeId, siteId ) ),
	};

	const deleteTheme = {
		label: translate( 'Delete' ),
		action: confirmDelete,
		hideForTheme: ( state, themeId, siteId, origin ) =>
			! isJetpackSite( state, siteId ) ||
			origin === 'wpcom' ||
			! getTheme( state, siteId, themeId ) ||
			isThemeActive( state, themeId, siteId ),
	};

	const customize = {
		icon: 'customize',
		getUrl: ( state, themeId, siteId, options ) =>
			addQueryArgs( getCustomizeUrl( state, themeId, siteId, isFSEActive ), {
				style_variation: options?.styleVariationSlug,
				from: 'theme-info',
			} ),
		hideForTheme: ( state, themeId, siteId ) =>
			! canCurrentUser( state, siteId, 'edit_theme_options' ) ||
			! isThemeActive( state, themeId, siteId ),
	};

	if ( isFSEActive ) {
		customize.label = translate( 'Edit', { comment: "label for button to edit a theme's design" } );
		customize.extendedLabel = translate( 'Edit this design' );
		customize.header = translate( 'Edit design on:', {
			comment: "label in the dialog for selecting a site for which to edit a theme's design",
		} );
	} else {
		customize.label = translate( 'Customize' );
		customize.extendedLabel = translate( 'Customize this design' );
		customize.header = translate( 'Customize on:', {
			comment: 'label in the dialog for selecting a site for which to customize a theme',
		} );
	}

	const tryandcustomize = {
		label: translate( 'Try & Customize' ),
		extendedLabel: translate( 'Try & Customize' ),
		header: translate( 'Try & Customize on:', {
			comment: 'label in the dialog for opening the Customizer with the theme in preview',
		} ),
		action: tryAndCustomizeAction,
		hideForTheme: ( state, themeId, siteId ) =>
			// Hide the Try & Customize when the Live Preview is supported.
			getIsLivePreviewSupported( state, themeId, siteId ) ||
			! shouldShowTryAndCustomize( state, themeId, siteId ),
	};

	const livePreview = {
		label: translate( 'Preview & Customize', {
			comment: 'label for previewing a block theme',
		} ),
		action: ( themeId, siteId ) => {
			return livePreviewAction( siteId, themeId, 'list' );
		},
		hideForTheme: ( state, themeId, siteId ) =>
			! getIsLivePreviewSupported( state, themeId, siteId ),
	};

	const preview = {
		label: translate( 'Demo site', {
			comment: 'label for previewing the theme demo website',
		} ),
		action: ( themeId, siteId ) => {
			return ( dispatch, getState ) => {
				const state = getState();
				if ( isWpcomTheme( state, themeId ) && ! isExternallyManagedTheme( state, themeId ) ) {
					return dispatch( themePreview( themeId, siteId ) );
				}
				return window.open(
					getThemeDemoUrl( state, themeId, siteId ),
					'_blank',
					'noreferrer,noopener'
				);
			};
		},
		hideForTheme: ( state, themeId, siteId ) => {
			return (
				getIsLivePreviewSupported( state, themeId, siteId ) ||
				! getThemeDemoUrl( state, themeId, siteId )
			);
		},
	};

	const signupLabel = ( state ) =>
		shouldSelectSite( {
			isLoggedIn: isUserLoggedIn( state ),
			siteCount: getCurrentUserSiteCount( state ),
			siteId: getSelectedSiteId( state ),
		} )
			? translate( 'Activate' )
			: translate( 'Get started' );

	const signup = {
		label: signupLabel,
		extendedLabel: signupLabel,
		getUrl: ( state, themeId, siteId, options ) => getThemeSignupUrl( state, themeId, options ),
		hideForTheme: ( state, themeId, siteId ) => isUserLoggedIn( state ) && siteId,
	};

	// "Try this theme": a link to the try-theme flow, which makes the visitor a new site with the
	// theme active to look around before buying. Offered in place of `signup` and `preview` to
	// visitors in the try-this-theme experiment, for themes that can be tried; the showcase and the
	// sheet choose between them (useTryThisThemeExperiment(), isThemeTryable()).
	// `tryTheme` is the whole offer for someone with no site: a logged-out visitor, or a user without
	// one. `tryThemeNewSite` sits beside Activate for a user with sites, so they can keep the sites
	// they have and still try the theme on a new one.
	const hasSites = ( state ) => isUserLoggedIn( state ) && getCurrentUserSiteCount( state ) > 0;
	const getTryUrl = ( state, themeId, siteId, options ) =>
		getTryThemeUrl( themeId, { styleVariationSlug: options?.styleVariationSlug } );

	const tryTheme = {
		label: translate( 'Try this theme', {
			comment: 'label for creating a site with this theme active to try it out',
		} ),
		extendedLabel: translate( 'Try this theme', {
			comment: 'label for creating a site with this theme active to try it out',
		} ),
		getUrl: getTryUrl,
		action: recordTryThemeClick,
		hideForTheme: ( state, themeId ) => hasSites( state ) || ! isThemeTryable( state, themeId ),
	};

	const tryThemeNewSite = {
		label: translate( 'Try in a new site', {
			comment: 'label for creating a new site with this theme active to try it out',
		} ),
		extendedLabel: translate( 'Try in a new site', {
			comment: 'label for creating a new site with this theme active to try it out',
		} ),
		getUrl: getTryUrl,
		action: recordTryThemeClick,
		hideForTheme: ( state, themeId ) => ! hasSites( state ) || ! isThemeTryable( state, themeId ),
	};

	const separator = {
		separator: true,
	};

	const info = {
		label: translate( 'Info', {
			comment: 'label for displaying the theme info sheet',
		} ),
		icon: 'info',
		getUrl: ( state, themeId, siteId, options ) =>
			getThemeDetailsUrl( state, themeId, siteId, options ),
	};

	return {
		customize,
		livePreview,
		preview,
		purchase,
		subscribe,
		upgradePlan,
		upgradePlanForBundledThemes,
		upgradePlanForExternallyManagedThemes,
		upgradePlanForDotOrgThemes,
		activate,
		tryandcustomize,
		deleteTheme,
		signup,
		tryTheme,
		tryThemeNewSite,
		separator,
		info,
	};
}

export const getWooMyCustomThemeOptions = ( { translate, siteAdminUrl, siteSlug, options } ) => {
	return {
		assembler: {
			key: 'assembler',
			label: translate( 'Quick editing in the Store Designer' ),
			extendedLabel: translate( 'Quick editing in the Store Designer' ),
			getUrl: () => {
				return `${ siteAdminUrl }admin.php?page=wc-admin&path=%2Fcustomize-store%2Fassembler-hub&customizing=true`;
			},
		},
		customize: {
			...options.customize,
			label: translate( 'Advanced customization in the Editor' ),
			extendedLabel: translate( 'Advanced customization in the Editor' ),
		},
		preview: {
			label: translate( 'Store preview' ),
			extendedLabel: translate( 'Store preview' ),
			getUrl: () => {
				return `//${ siteSlug }`;
			},
		},
	};
};

const connectOptionsHoc = connect(
	( state, props ) => {
		const { siteId, origin = siteId, locale } = props;
		const isLoggedOut = ! isUserLoggedIn( state );

		/* eslint-disable wpcalypso/redux-no-bound-selectors */
		const mapGetUrl = ( getUrl ) => ( t, options ) =>
			localizeThemesPath( getUrl( state, t, siteId, options ), locale, isLoggedOut );
		const mapHideForTheme = ( hideForTheme ) => ( t, s ) =>
			hideForTheme( state, t, s ?? siteId, origin );
		const mapLabel = ( label ) => label( state );

		return mapValues( getAllThemeOptions( props ), ( option, key ) => {
			return Object.assign(
				{ key },
				option,
				option.getUrl ? { getUrl: mapGetUrl( option.getUrl ) } : {},
				option.hideForTheme ? { hideForTheme: mapHideForTheme( option.hideForTheme ) } : {},
				option.label
					? { label: typeof option.label === 'function' ? mapLabel( option.label ) : option.label }
					: {}
			);
		} );
		/* eslint-enable wpcalypso/redux-no-bound-selectors */
	},
	( dispatch, props ) => {
		const { siteId, source = 'unknown' } = props;
		const options = pickBy( getAllThemeOptions( props ), ( option ) => option.action );
		let mapAction;

		if ( siteId ) {
			mapAction = ( action ) => ( t ) => action( t, siteId, source );
		} else {
			// Bind only source.
			mapAction = ( action ) => ( t, s ) => action( t, s, source );
		}

		return bindActionCreators(
			mapValues( options, ( { action } ) => mapAction( action ) ),
			dispatch
		);
	},
	( options, actions, ownProps ) => {
		const { defaultOption, secondaryOption, getScreenshotOption } = ownProps;
		options = mapValues( options, ( option, name ) => {
			if ( option.hasOwnProperty( 'action' ) ) {
				return { ...option, action: actions[ name ] };
			}
			return option;
		} );

		return {
			...ownProps,
			options,
			defaultOption: options[ defaultOption ],
			secondaryOption: secondaryOption ? options[ secondaryOption ] : null,
			getScreenshotOption: ( theme ) => options[ getScreenshotOption( theme ) ],
		};
	}
);

export const connectOptions = compose( localize, withIsFSEActive, connectOptionsHoc );
