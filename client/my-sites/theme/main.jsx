import { isAutomatticianQuery } from '@automattic/api-queries';
import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import {
	FEATURE_UPLOAD_THEMES,
	WPCOM_FEATURES_INSTALL_PLUGINS,
	FEATURE_INSTALL_THEMES,
	WPCOM_FEATURES_COMMUNITY_THEMES,
} from '@automattic/calypso-products';
import page from '@automattic/calypso-router';
import { Button, Card } from '@automattic/components';
import { getThemeIdFromStylesheet, Onboard } from '@automattic/data-stores';
import {
	DEFAULT_GLOBAL_STYLES_VARIATION_SLUG,
	ThemePreview as ThemeWebPreview,
	getDesignPreviewUrl,
	isDefaultGlobalStylesVariationSlug,
} from '@automattic/design-picker';
import { localizeUrl } from '@automattic/i18n-utils';
import { isWithinBreakpoint, subscribeIsWithinBreakpoint } from '@automattic/viewport';
import { useQuery } from '@tanstack/react-query';
import {
	Button as WPButton,
	MenuItem,
	Dropdown,
	Notice,
	NavigableMenu,
	ExternalLink,
	privateApis,
} from '@wordpress/components';
import { createHigherOrderComponent } from '@wordpress/compose';
import { chevronDown, chevronUp, Icon, external, fullscreen } from '@wordpress/icons';
import { __dangerousOptInToUnstableAPIsOnlyForCoreModules } from '@wordpress/private-apis';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import clsx from 'clsx';
import { localize, getLocaleSlug, useTranslate } from 'i18n-calypso';
import photon from 'photon';
import PropTypes from 'prop-types';
import { Component } from 'react';
import { connect } from 'react-redux';
import titlecase from 'to-title-case';
import AsyncLoad from 'calypso/components/async-load';
import Banner from 'calypso/components/banner';
import DocumentHead from 'calypso/components/data/document-head';
import QueryActiveTheme from 'calypso/components/data/query-active-theme';
import QueryCanonicalTheme from 'calypso/components/data/query-canonical-theme';
import QueryProductsList from 'calypso/components/data/query-products-list';
import QuerySitePlans from 'calypso/components/data/query-site-plans';
import QuerySitePurchases from 'calypso/components/data/query-site-purchases';
import QueryUserPurchases from 'calypso/components/data/query-user-purchases';
import SyncActiveTheme from 'calypso/components/data/sync-active-theme';
import InlineSupportLink from 'calypso/components/inline-support-link';
import Main from 'calypso/components/main';
import NavigationHeader from 'calypso/components/navigation-header';
import PremiumGlobalStylesUpgradeModal from 'calypso/components/premium-global-styles-upgrade-modal';
import ThemeSiteSelectorModal from 'calypso/components/theme-site-selector-modal';
import ThemeTierBadge from 'calypso/components/theme-tier/theme-tier-badge';
import { getProductionSiteId } from 'calypso/dashboard/sites/staging-site/utils';
import { HOSTING_THEME_SELCETED_HASH } from 'calypso/hosting/constants';
import { withCompleteLaunchpadTasksWithNotice } from 'calypso/launchpad/hooks/with-complete-launchpad-tasks-with-notice';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { ClassicColorSchemeProvider, withColorScheme } from 'calypso/lib/color-scheme';
import { decodeEntities } from 'calypso/lib/formatting';
import { PerformanceTrackerStop } from 'calypso/lib/performance-tracking';
import ActivationModal from 'calypso/my-sites/themes/activation-modal';
import {
	canTryTheme,
	localizeThemesPath,
	shouldEnableThemesColorScheme,
	shouldSelectSite,
} from 'calypso/my-sites/themes/helpers';
import { consumeThemeActivationToken } from 'calypso/my-sites/themes/theme-activation-token';
import { connectOptions } from 'calypso/my-sites/themes/theme-options';
import ThemePreview from 'calypso/my-sites/themes/theme-preview';
import { BuildActions, StudioButton } from 'calypso/site-starters/components/build-actions';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
} from 'calypso/site-starters/components/starter-preview-dock';
import { getPreviewFrameUrl } from 'calypso/site-starters/lib/preview-frame-url';
import { useSelector } from 'calypso/state';
import { recordTracksEvent } from 'calypso/state/analytics/actions';
import { getCurrentUserSiteCount, isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { successNotice, errorNotice } from 'calypso/state/notices/actions';
import { getProductsList } from 'calypso/state/products-list/selectors';
import { canCurrentUser } from 'calypso/state/selectors/can-current-user';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import getProductionSiteForWpcomStaging from 'calypso/state/selectors/get-production-site-for-wpcom-staging';
import getSiteEditorUrl from 'calypso/state/selectors/get-site-editor-url';
import isSiteAutomatedTransfer from 'calypso/state/selectors/is-site-automated-transfer';
import isSiteWpcomStaging from 'calypso/state/selectors/is-site-wpcom-staging';
import isSiteWPForTeams from 'calypso/state/selectors/is-site-wpforteams';
import isVipSite from 'calypso/state/selectors/is-vip-site';
import siteHasFeature from 'calypso/state/selectors/site-has-feature';
import { useSiteOption } from 'calypso/state/sites/hooks';
import { useSiteGlobalStylesStatus } from 'calypso/state/sites/hooks/use-site-global-styles-status';
import { getCurrentPlan, isSiteOnECommerceTrial } from 'calypso/state/sites/plans/selectors';
import { getSiteSlug, isJetpackSite } from 'calypso/state/sites/selectors';
import {
	installTheme,
	livePreview,
	setThemePreviewOptions,
	themeStartActivationSync as themeStartActivationSyncAction,
} from 'calypso/state/themes/actions';
import { suffixThemeIdForInstall } from 'calypso/state/themes/actions/suffix-theme-id-for-install';
import { useIsThemeAllowedOnSite } from 'calypso/state/themes/hooks/use-is-theme-allowed-on-site';
import { useThemeTierForTheme } from 'calypso/state/themes/hooks/use-theme-tier-for-theme';
import {
	doesThemeBundleSoftwareSet,
	isThemeActive,
	isThemePremium,
	isPremiumThemeAvailable,
	isSiteEligibleForBundledSoftware,
	isWpcomTheme as isThemeWpcom,
	getCanonicalTheme,
	getTheme,
	getThemeDemoUrl,
	getThemeDetailsUrl,
	getThemeRequestErrors,
	shouldShowActivationModal,
	shouldShowTryAndCustomize,
	isExternallyManagedTheme as getIsExternallyManagedTheme,
	isSiteEligibleForManagedExternalThemes as getIsSiteEligibleForManagedExternalThemes,
	isMarketplaceThemeSubscribed as getIsMarketplaceThemeSubscribed,
	isThemeActivationSyncStarted as getIsThemeActivationSyncStarted,
	getIsLivePreviewSupported,
	getThemeType,
	isThemeWooCommerce,
	isActivatingTheme as getIsActivatingTheme,
	isInstallingTheme as getIsInstallingTheme,
	hasActivatedTheme as getHasActivatedTheme,
	getActiveTheme,
} from 'calypso/state/themes/selectors';
import { getIsLoadingCart } from 'calypso/state/themes/selectors/get-is-loading-cart';
import { getBackPath } from 'calypso/state/themes/themes-ui/selectors';
import { getSelectedSite, getSelectedSiteId } from 'calypso/state/ui/selectors';
import EligibilityWarningModal from '../themes/atomic-transfer-dialog';
import ThemeActiveBadge from './theme-active-badge';
import ThemeDownloadCard from './theme-download-card';
import ThemeFeaturesCard from './theme-features-card';
import ThemeNotFoundError from './theme-not-found-error';
import ThemeStyleVariations from './theme-style-variations';
import ThemeSupportTab from './theme-support-tab';

import './style.scss';

const loadFullPreview = () =>
	import(
		/* webpackChunkName: "async-load-calypso-site-starters-components-starter-preview-modal" */
		'calypso/site-starters/components/starter-preview-modal'
	);

const loadJitm = () =>
	import( /* webpackChunkName: "async-load-calypso-blocks-jitm" */ 'calypso/blocks/jitm' );
const loadGlobalNotices = () =>
	import(
		/* webpackChunkName: "async-load-calypso-components-global-notices" */ 'calypso/components/global-notices'
	);

const { unlock } = __dangerousOptInToUnstableAPIsOnlyForCoreModules(
	'I acknowledge private features are not for use in themes or plugins and doing so will break in the next version of WordPress.',
	'@wordpress/components'
);

const { Badge } = unlock( privateApis );

const SiteIntent = Onboard.SiteIntent;

/**
 * Secondary Theme Sheet CTA: when the wpcom theme API marks a theme with a
 * matching blueprint archive (has_blueprint / blueprint_id), offer to build a
 * new WoA site from it via the onboarding blueprint flow.
 *
 * A function component (rather than a ThemeSheet method) so it can read the
 * Automattician check via the `isAutomatticianQuery` hook. Gated to
 * Automatticians for now, behind the `themes/blueprint-cta` feature flag.
 */
function BlueprintCtaButton( {
	hasBlueprint,
	blueprintId,
	themeId,
	themeType,
	themeTier,
	isLoading,
	recordTracksEvent: recordCtaTracksEvent,
} ) {
	const translate = useTranslate();
	const { data: isAutomattician } = useQuery( isAutomatticianQuery() );

	if (
		! config.isEnabled( 'themes/blueprint-cta' ) ||
		! isAutomattician ||
		! hasBlueprint ||
		! blueprintId
	) {
		return null;
	}

	// The onboarding blueprint step accepts a blueprint-library post id or slug via ?blueprint=.
	// wow_funnel=blueprint builds the Atomic site from the blueprint's archive *before* checkout,
	// so the finished site is waiting the moment the customer pays; dest=site-spec hands them to
	// the AI site-spec afterwards. The step falls back to the legacy Simple-site runner when the
	// blueprint has no archive.
	// from_wfm=1 opts this CTA into the WoW fleet: /sites/new hands out a
	// pre-provisioned Atomic site instead of building one, so the customer skips
	// the provision wait. Purely an opt-in hint — the server falls back to the
	// ordinary funnel build when the fleet is disabled, empty, or contended.
	const href = addQueryArgs( '/setup/onboarding/blueprint', {
		blueprint: blueprintId,
		wow_funnel: 'blueprint',
		from_wfm: 1,
		dest: 'site-spec',
		ref: `theme-${ themeId }`,
	} );

	return (
		<Button
			className="theme__sheet-blueprint-button"
			href={ href }
			onClick={ () =>
				recordCtaTracksEvent( 'calypso_theme_sheet_blueprint_button_click', {
					theme: themeId,
					theme_type: themeType,
					theme_tier: themeTier?.slug,
					blueprint_id: blueprintId,
				} )
			}
			disabled={ isLoading }
		>
			{ translate( 'Build a site with this blueprint' ) }
		</Button>
	);
}

class ThemeSheet extends Component {
	static displayName = 'ThemeSheet';

	static propTypes = {
		themeId: PropTypes.string,
		name: PropTypes.string,
		author: PropTypes.string,
		screenshot: PropTypes.string,
		screenshots: PropTypes.array,
		description: PropTypes.string,
		descriptionLong: PropTypes.oneOfType( [
			PropTypes.string,
			PropTypes.bool, // happens if no content: false
		] ),
		supportDocumentation: PropTypes.oneOfType( [
			PropTypes.string,
			PropTypes.bool, // happens if no content: false
		] ),
		download: PropTypes.string,
		taxonomies: PropTypes.object,
		stylesheet: PropTypes.string,
		retired: PropTypes.bool,
		// Connected props
		isLoggedIn: PropTypes.bool,
		isThemesColorSchemeEnabled: PropTypes.bool,
		siteCount: PropTypes.number,
		isActive: PropTypes.bool,
		isThemePurchased: PropTypes.bool,
		isAtomic: PropTypes.bool,
		isStandaloneJetpack: PropTypes.bool,
		isSiteRoute: PropTypes.bool,
		siteId: PropTypes.number,
		siteSlug: PropTypes.string,
		backPath: PropTypes.string,
		isWpcomTheme: PropTypes.bool,
		softLaunched: PropTypes.bool,
		// eslint-disable-next-line camelcase -- passed through from the wpcom theme API.
		has_blueprint: PropTypes.bool,
		// A dotcomblueprints post slug (string); numeric blueprint-library ids are also tolerated.
		// eslint-disable-next-line camelcase -- passed through from the wpcom theme API.
		blueprint_id: PropTypes.oneOfType( [ PropTypes.string, PropTypes.number ] ),
		defaultOption: PropTypes.shape( {
			label: PropTypes.string,
			action: PropTypes.func,
			getUrl: PropTypes.func,
		} ),
		secondaryOption: PropTypes.shape( {
			label: PropTypes.string,
			action: PropTypes.func,
			getUrl: PropTypes.func,
		} ),
		isExternallyManagedTheme: PropTypes.bool,
		isSiteEligibleForManagedExternalThemes: PropTypes.bool,
		installTheme: PropTypes.func,
		canUserEditThemeOptions: PropTypes.bool,
		siteEditorUrl: PropTypes.string,
		themeInstallId: PropTypes.string,
	};

	static defaultProps = {
		section: '',
	};

	/**
	 * Disabled button checks `isLoading` to determine if a the buttons should be disabled
	 * Its assigned to state to guarantee the initial state will be the same for SSR
	 */
	state = {
		previewDevice: 'desktop',
		fullPreview: null,
		showUnlockStyleUpgradeModal: false,
		isAtomicTransferCompleted: false,
		isRedirectingToEditorWebPreview: false,
		isSiteSelectorModalVisible: false,
		isActivationModalVisible: false,
		isWide: isWithinBreakpoint( '>960px' ),
	};

	// This is a plain instance property because we only want to know the state of the
	// hash at the time of the component mounting.
	// Checking hash in `componentDidMount` to preserve SSR behavior.
	isThemeSelectedTask = false;

	scrollToTop = () => {
		window.scroll( 0, 0 );
	};

	componentDidMount() {
		// Fetch the full preview's code once the page is idle, so it opens without a wait.
		if ( this.isBuildFlow() ) {
			( window.requestIdleCallback ?? window.setTimeout )( () =>
				loadFullPreview().catch( () => {} )
			);
		}

		this.isThemeSelectedTask = window.location.hash === HOSTING_THEME_SELCETED_HASH;

		this.scrollToTop();

		const { syncActiveTheme, themeStartActivationSync, siteId, themeId } = this.props;
		if ( syncActiveTheme ) {
			themeStartActivationSync( siteId, themeId );
		}

		// Subscribe to breakpoint changes to switch to a compact breadcrumb on mobile.
		this.unsubscribeBreakpoint = subscribeIsWithinBreakpoint( '>960px', ( isWide ) => {
			this.setState( { isWide } );
		} );

		this.maybeAutoActivate();
	}

	componentDidUpdate( prevProps ) {
		const { themeId, defaultOption } = this.props;
		if ( themeId !== prevProps.themeId ) {
			this.scrollToTop();
		}

		if ( defaultOption?.key !== prevProps.defaultOption?.key ) {
			this.maybeAutoActivate();
		}

		if (
			this.props.hasActivatedTheme &&
			! prevProps.hasActivatedTheme &&
			this.props.isActive &&
			! prevProps.isActive &&
			( this.isThemeSelectedTask || this.props.defaultOption?.key === 'activate' )
		) {
			const noticeSettings = {
				id: 'site-theme-activated',
				duration: 10000,
			};
			this.props.completeLaunchpadTasks(
				[ 'site_theme_selected' ],
				this.props.translate( 'Congratulations! You’ve activated your theme!' ),
				noticeSettings
			);
		}
	}

	componentWillUnmount() {
		this.unsubscribeBreakpoint();
	}

	maybeAutoActivate() {
		const { defaultOption, siteId, themeId } = this.props;
		if (
			defaultOption?.key === 'activate' &&
			consumeThemeActivationToken(
				getQueryArg( window.location.href, 'activating' ),
				themeId,
				siteId
			)
		) {
			this.onButtonClick();
		}
	}

	isLoaded = () => {
		// We need to make sure the theme object has been loaded including full details
		// (and not just without, as would've been stored by the `<QueryThemes />` (plural!)
		// component used by the theme showcase's list view).
		return !! this.props.name;
	};

	isLoading = () => {
		return (
			this.props.isLoading ||
			this.state.isRedirectingToEditorWebPreview ||
			this.isRequestingActivatingTheme()
		);
	};

	isRequestingActivatingTheme = () => {
		const { isThemeActivationSyncStarted, isActivatingTheme, isInstallingTheme } = this.props;
		const { isAtomicTransferCompleted } = this.state;
		return (
			( isThemeActivationSyncStarted && ! isAtomicTransferCompleted ) ||
			isActivatingTheme ||
			isInstallingTheme
		);
	};

	// If a theme has been removed by a theme shop, then the theme will still exist and a8c will take over any support responsibilities.
	isRemoved = () =>
		!! this.props.taxonomies?.theme_status?.find( ( status ) => status.slug === 'removed' );

	onBeforeOptionAction = () => {
		this.props.setThemePreviewOptions(
			this.props.themeId,
			this.props.defaultOption,
			this.props.secondaryOption,
			{
				dispatchLivePreview: this.dispatchLivePreview,
				styleVariation: this.getSelectedStyleVariation(),
			}
		);
	};

	onButtonClick = ( event ) => {
		const { isLoggedIn, siteCount, siteId } = this.props;

		if ( shouldSelectSite( { isLoggedIn, siteCount, siteId } ) ) {
			event?.preventDefault();
			this.setState( { isSiteSelectorModalVisible: true } );
			return;
		}

		this.onBeforeOptionAction();

		// Intercept activation so the user can preview the new theme and choose
		// between a basic and a full setup, when applicable.
		if ( this.props.defaultOption?.key === 'activate' && this.props.shouldShowActivationModal ) {
			event?.preventDefault();
			this.setState( { isActivationModalVisible: true } );
			return;
		}

		this.props.defaultOption.action?.( this.props.themeId );
	};

	closeActivationModal = () => {
		this.setState( { isActivationModalVisible: false } );
	};

	onUnlockStyleButtonClick = () => {
		this.props.recordTracksEvent(
			'calypso_theme_sheet_global_styles_gating_modal_show',
			this.getPremiumGlobalStylesEventProps()
		);

		this.setState( { showUnlockStyleUpgradeModal: true } );
	};

	onStyleVariationClick = ( variation ) => {
		this.props.recordTracksEvent( 'calypso_theme_sheet_style_variation_click', {
			theme_name: this.props.themeId,
			style_variation: variation.slug,
		} );

		if ( typeof window !== 'undefined' ) {
			const params = new URLSearchParams( window.location.search );
			if ( variation.slug !== DEFAULT_GLOBAL_STYLES_VARIATION_SLUG ) {
				params.set( 'style_variation', variation.slug );
			} else {
				params.delete( 'style_variation' );
			}

			const paramsString = params.toString().length ? `?${ params.toString() }` : '';
			page( `${ window.location.pathname }${ paramsString }` );
		}
	};

	getValidSections = () => {
		const validSections = [];
		validSections.push( '' ); // Default section

		if ( ! this.props.isPremium && this.props.supportDocumentation ) {
			validSections.push( 'setup' );
		}

		validSections.push( 'support' );
		return validSections;
	};

	validateSection = ( section ) => {
		if ( this.getValidSections().indexOf( section ) === -1 ) {
			return this.getValidSections()[ 0 ];
		}
		return section;
	};

	trackFeatureClick = ( feature ) => {
		this.props.recordTracksEvent( 'calypso_theme_sheet_feature_click', {
			theme_name: this.props.themeId,
			feature,
		} );
	};

	previewAction = ( event, type, source ) => {
		const { isLivePreviewSupported } = this.props;
		if ( event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ) {
			return;
		}

		event.preventDefault();

		const previewSource = isLivePreviewSupported ? 'live-preview' : 'regular';

		this.props.recordTracksEvent( 'calypso_theme_live_demo_preview_click', {
			theme: this.props.themeId,
			type,
			source,
			has_live_preview_cta: isLivePreviewSupported,
		} );

		const { preview } = this.props.options;
		this.onBeforeOptionAction();

		this.props.setThemePreviewOptions(
			this.props.themeId,
			this.props.defaultOption,
			this.props.secondaryOption,
			{
				dispatchLivePreview: this.dispatchLivePreview.bind( this ),
				styleVariation: this.getSelectedStyleVariation(),
				previewSource: previewSource,
			}
		);

		return preview.action( this.props.themeId );
	};

	shouldRenderForStaging() {
		// isExternallyManagedTheme determines if a theme is paid or not
		const { isExternallyManagedTheme, isMarketplaceThemeSubscribed, isWpcomStaging } = this.props;
		return isExternallyManagedTheme && isWpcomStaging && ! isMarketplaceThemeSubscribed;
	}

	shouldRenderPreviewButton() {
		const { isWPForTeamsSite, demoUrl, isActive, retired } = this.props;

		if ( retired && ! isActive ) {
			return false;
		}

		return demoUrl && ! isWPForTeamsSite && ! this.shouldRenderForStaging();
	}

	shouldRenderUnlockStyleButton() {
		const { defaultOption, selectedStyleVariationSlug, shouldLimitGlobalStyles, styleVariations } =
			this.props;
		const isNonDefaultStyleVariation = ! isDefaultGlobalStylesVariationSlug(
			selectedStyleVariationSlug
		);

		return (
			shouldLimitGlobalStyles &&
			defaultOption?.key === 'activate' &&
			styleVariations.length > 0 &&
			isNonDefaultStyleVariation
		);
	}

	isWebPreviewAvailable() {
		return (
			this.props.isWpcomTheme &&
			! this.props.isExternallyManagedTheme &&
			! this.props.stylesheet.startsWith( 'a8c' )
		);
	}

	isThemeAvailable() {
		const { demoUrl, retired } = this.props;
		return demoUrl && ! retired;
	}

	getFullLengthScreenshot() {
		// Results are being returned with photon params like `?w=…`. This makes the photon
		// module abort and return null. Strip query string.
		return this.props.screenshots?.[ 0 ]?.replace( /\?.*/, '' ) ?? null;
	}

	/**
	 * Render screenshot for either non-wpcom or externally-managed themes.
	 */
	renderScreenshot() {
		const {
			name: themeName,
			demoUrl,
			translate,
			screenshot,
			isExternallyManagedTheme,
		} = this.props;

		// Partner themes have their fullpage screenshot in the first position of screenshots.
		const screenshotFull = isExternallyManagedTheme ? this.getFullLengthScreenshot() : screenshot;
		const width = 735;
		// Photon may return null, allow fallbacks
		const photonSrc = screenshotFull && photon( screenshotFull, { width } );
		const img = screenshotFull && (
			<img
				alt={
					// translators: %s is the theme name. Eg Twenty Twenty.
					translate( 'Screenshot of the %(themeName)s theme', {
						args: { themeName },
					} )
				}
				className="theme__sheet-img"
				src={ photonSrc || screenshotFull }
				srcSet={ photonSrc && `${ photon( screenshotFull, { width, zoom: 2 } ) } 2x` }
			/>
		);

		if ( this.isThemeAvailable() && ! this.shouldRenderForStaging() ) {
			return (
				<a
					className="theme__sheet-screenshot is-active"
					href={ demoUrl }
					onClick={ ( e ) => {
						this.previewAction( e, 'screenshot', 'preview' );
					} }
					rel="noopener noreferrer"
				>
					{ this.shouldRenderPreviewButton() && (
						<Button className="theme__sheet-preview-demo-site">
							{ translate( 'Preview demo site' ) }
							<Icon icon={ external } size={ 16 } />
						</Button>
					) }
					{ img }
				</a>
			);
		}

		return (
			<div className="theme__sheet-screenshot">
				{ this.shouldRenderPreviewButton() && (
					<Button
						className="theme__sheet-preview-demo-site"
						onClick={ ( e ) => {
							this.previewAction( e, 'link', 'preview' );
						} }
					>
						{ translate( 'Preview demo site' ) }
						<Icon icon={ external } size={ 16 } />
					</Button>
				) }
				{ img }
			</div>
		);
	}

	/**
	 * The page built around starting in Studio or an AI app. People signed in with a site picked keep
	 * the page they know, where Activate puts the theme on that site, and so do paid partner themes.
	 */
	isBuildFlow = () =>
		config.isEnabled( 'themes/build-actions' ) &&
		! ( this.props.isLoggedIn && this.props.siteId ) &&
		// Studio and a new site can't install partner or marketplace themes, which are bought.
		! this.props.isExternallyManagedTheme;

	getStudioPrompt = () =>
		`Build me a site with the ${ this.props.name } theme from WordPress.com (https://wordpress.com/theme/${ this.props.themeId }).`;

	getAgentPrompt = () =>
		`Use the WordPress.com connector to create a new site with the ${ this.props.themeId } theme (https://wordpress.com/theme/${ this.props.themeId }). Then, ask the user what the site is for, and edit the text and images on the site to fit.`;

	openFullPreview = () => {
		this.props.recordTracksEvent( 'calypso_theme_sheet_full_preview_click', {
			theme: this.props.themeId,
		} );
		// If the chunk is gone, say after a deploy, the demo opens in a new tab instead.
		loadFullPreview().then(
			( fullPreview ) => this.setState( { fullPreview } ),
			() => window.open( this.props.demoUrl, '_blank', 'noopener,noreferrer' )
		);
	};

	renderFullPreview = () => {
		const { demoUrl, name, themeId } = this.props;
		const { fullPreview, previewDevice } = this.state;
		if ( ! fullPreview || ! demoUrl ) {
			return null;
		}
		return (
			<fullPreview.StarterPreviewModal
				title={ name }
				src={ getPreviewFrameUrl( demoUrl ) ?? demoUrl }
				previewUrl={ demoUrl }
				device={ previewDevice }
				onDeviceChange={ ( device ) => this.setState( { previewDevice: device } ) }
				onClose={ () => this.setState( { fullPreview: null } ) }
				actions={
					<StudioButton
						className="site-starter-preview-modal__start"
						prompt={ this.getStudioPrompt() }
						onClick={ () =>
							this.props.recordTracksEvent( 'calypso_theme_sheet_use_theme_studio_click', {
								theme: themeId,
								source: 'full_preview',
							} )
						}
					/>
				}
			/>
		);
	};

	/**
	 * Render web preview for wpcom themes.
	 */
	renderWebPreview = () => {
		const { locale, siteSlug, stylesheet, styleVariations, themeId, translate } = this.props;
		const baseStyleVariation = styleVariations.find( ( style ) =>
			isDefaultGlobalStylesVariationSlug( style.slug )
		);
		const baseStyleVariationInlineCss = baseStyleVariation?.inline_css || '';
		const selectedStyleVariationInlineCss = this.getSelectedStyleVariation()?.inline_css || '';
		const url = getDesignPreviewUrl(
			{ slug: themeId, recipe: { stylesheet } },
			{ language: locale, viewport_unit_to_px: true }
		);

		// Normally, the ThemeWebPreview component will generate the iframe token via uuid.
		// Given that this page supports SSR, using uuid will cause hydration mismatch.
		// To avoid this, we pass a custom token that consists of the theme ID and user/anon ID.
		const iframeToken = themeId;
		if ( typeof document !== 'undefined' ) {
			iframeToken.concat( '-', getTracksAnonymousUserId() ?? siteSlug );
		}

		if ( this.isBuildFlow() ) {
			// Clicking the preview opens Full preview too; keyboard users have the button in the dock.
			// The full preview sits outside it, so its clicks don't bubble back up through the portal.
			return (
				<>
					{ /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */ }
					<div
						className={ clsx( 'theme__sheet-web-preview has-dock', {
							'is-zoomable': this.shouldRenderPreviewButton(),
						} ) }
						data-device={ this.state.previewDevice }
						// The screenshot shows at once, until the live site has loaded over it.
						style={
							this.props.screenshot
								? {
										'--theme-screenshot': `image-set(url(${ photon( this.props.screenshot, {
											width: 1000,
										} ) }) 1x, url(${ photon( this.props.screenshot, {
											width: 1000,
											zoom: 2,
										} ) }) 2x)`,
									}
								: undefined
						}
						onClick={ ( e ) => {
							if (
								this.shouldRenderPreviewButton() &&
								! e.target.closest( '.site-starter-preview-dock' )
							) {
								this.openFullPreview();
							}
						} }
					>
						<ThemeWebPreview
							url={ url }
							inlineCss={ baseStyleVariationInlineCss + selectedStyleVariationInlineCss }
							iframeScaleRatio={ 0.75 }
							iframeToken={ iframeToken }
							isShowFrameBorder={ false }
							isShowDeviceSwitcher={ false }
						/>
						<StarterPreviewDock className="theme__sheet-preview-dock" transitionActive={ false }>
							<PreviewDeviceToggle
								device={ this.state.previewDevice }
								onChange={ ( previewDevice ) => this.setState( { previewDevice } ) }
							/>
							{ this.shouldRenderPreviewButton() && (
								<WPButton
									__next40pxDefaultSize
									size="compact"
									className="theme__sheet-full-preview"
									onClick={ this.openFullPreview }
								>
									<Icon icon={ fullscreen } size={ 18 } />
									{ translate( 'Full preview' ) }
								</WPButton>
							) }
						</StarterPreviewDock>
					</div>
					{ this.renderFullPreview() }
				</>
			);
		}

		if ( ! this.shouldRenderPreviewButton() ) {
			return (
				<div className="theme__sheet-web-preview">
					<ThemeWebPreview
						url={ url }
						inlineCss={ baseStyleVariationInlineCss + selectedStyleVariationInlineCss }
						iframeScaleRatio={ 0.5 }
						iframeToken={ iframeToken }
						isShowFrameBorder={ false }
						isShowDeviceSwitcher={ false }
						isFitHeight
					/>
				</div>
			);
		}

		return (
			<div
				className="theme__sheet-web-preview is-clickable"
				role="button"
				tabIndex="0"
				onClick={ ( e ) => {
					this.previewAction( e, 'link', 'preview' );
				} }
				onKeyDown={ ( e ) => {
					if ( e.key === 'Enter' ) {
						this.previewAction( e, 'link', 'preview' );
					}
				} }
			>
				<Button className="theme__sheet-preview-demo-site">
					{ translate( 'Preview demo site' ) }
				</Button>
				<ThemeWebPreview
					url={ url }
					inlineCss={ baseStyleVariationInlineCss + selectedStyleVariationInlineCss }
					iframeScaleRatio={ 0.5 }
					iframeToken={ iframeToken }
					isShowFrameBorder={ false }
					isShowDeviceSwitcher={ false }
					isFitHeight
				/>
			</div>
		);
	};

	renderSectionContent = () => {
		const { isPremium, supportDocumentation, themeId } = this.props;
		const isBuildFlow = this.isBuildFlow();

		return (
			<div className="theme__sheet-content">
				{ config.isEnabled( 'jitms' ) && this.props.siteSlug && (
					<AsyncLoad
						require={ loadJitm }
						placeholder={ null }
						messagePath="calypso:theme:admin_notices"
					/>
				) }
				{ this.isLoaded() && (
					<>
						{ this.renderOverviewTab() }
						{ ! isBuildFlow && ! isPremium && supportDocumentation && this.renderSetupTab() }
						<ThemeSupportTab themeId={ themeId } />
					</>
				) }
			</div>
		);
	};

	renderHeader = () => {
		const {
			author,
			isWPForTeamsSite,
			name,
			retired,
			softLaunched,
			translate,
			themeId,
			siteId,
			siteSlug,
			isActive,
		} = this.props;
		const placeholder = <span className="theme__sheet-placeholder">loading.....</span>;
		const title = name || placeholder;
		const tag = author ? translate( 'by %(author)s', { args: { author: author } } ) : placeholder;
		const shouldRenderButton = ! isWPForTeamsSite && ! this.shouldRenderForStaging();

		return (
			<div className="theme__sheet-header">
				<div className="theme__sheet-main">
					<div className="theme__sheet-main-info">
						<h1 className="theme__sheet-main-info-title">
							<div className="theme__sheet-main-info-badges">
								{ isActive && <ThemeActiveBadge /> }
								<ThemeTierBadge
									className="theme__sheet-main-info-type"
									showUpgradeBadge
									showPartnerPrice
									themeId={ themeId }
									siteId={ siteId }
									siteSlug={ siteSlug }
									isThemeRetired={ retired }
									isThemeActiveForSite={ isActive }
								/>
							</div>

							{ title }
							{ softLaunched && (
								<span className="theme__sheet-bar-soft-launched">{ translate( 'A8C Only' ) }</span>
							) }
						</h1>
						<span className="theme__sheet-main-info-tag">{ tag }</span>
					</div>
					<div className="theme__sheet-main-actions">
						{ ! this.isBuildFlow() && this.renderPreviewButton() }
						{ shouldRenderButton &&
							( this.shouldRenderUnlockStyleButton()
								? this.renderUnlockStyleButton()
								: this.renderButton() ) }
						{ this.renderBlueprintButton() }
					</div>
					{ this.renderDisclaimer() }
				</div>
				{ ! retired && ! this.isBuildFlow() && this.renderStyleVariations() }
			</div>
		);
	};

	renderDisclaimer = () => {
		const { is_commercial, external_support_url, translate } = this.props;
		if ( ! is_commercial ) {
			return null;
		}

		return (
			<Badge style={ { width: '100%' } }>
				{ /* Wrap the content in another <span> to prevent truncation. */ }
				<span style={ { whiteSpace: 'pre-wrap' } }>
					{ translate( 'This theme offers additional paid commercial upgrades or support.' ) }
					{ external_support_url && (
						<>
							&nbsp;
							<ExternalLink href={ external_support_url } style={ { color: 'inherit' } }>
								{ translate( 'View support' ) }
							</ExternalLink>
						</>
					) }
				</span>
			</Badge>
		);
	};

	renderStyleVariations = () => {
		const { isFreePlan, themeTier, shouldLimitGlobalStyles, styleVariations } = this.props;

		const isFreeTier = isFreePlan && themeTier?.slug === 'free';
		const shouldSplitDefaultVariation = isFreeTier;

		const needsUpgrade = isFreePlan || shouldLimitGlobalStyles;

		return (
			styleVariations.length > 0 && (
				<ThemeStyleVariations
					splitDefaultVariation={ shouldSplitDefaultVariation || needsUpgrade }
					selectedVariation={ this.getSelectedStyleVariation() }
					variations={ styleVariations }
					needsUpgrade={ needsUpgrade }
					onClick={ this.onStyleVariationClick }
				/>
			)
		);
	};

	renderDescription = () => {
		// The narrow sidebar shows the short description; the long one carries screenshots.
		if ( this.props.descriptionLong && ! this.isBuildFlow() ) {
			// eslint-disable-next-line react/no-danger
			return <div dangerouslySetInnerHTML={ { __html: this.props.descriptionLong } } />;
		}
		// description doesn't contain any formatting, so we don't need to dangerouslySetInnerHTML
		return <div>{ this.props.description }</div>;
	};

	renderRetiredNotice = () => {
		const { retired, isActive, isLoggedIn } = this.props;
		if ( ! retired ) {
			return null;
		}

		const description = isActive
			? this.props.translate(
					'This theme has been retired and will only receive security updates. {{learnMoreLink}}Learn more{{/learnMoreLink}}',
					{
						components: {
							learnMoreLink: <InlineSupportLink supportContext="themes-retired" />,
						},
					}
				)
			: this.props.translate(
					'This theme has been retired and will only receive security updates. It is no longer available to sites that are not already using it. {{learnMoreLink}}Learn more{{/learnMoreLink}}',
					{
						components: {
							learnMoreLink: (
								<InlineSupportLink
									supportContext="themes-retired"
									showSupportModal={ isLoggedIn }
								/>
							),
						},
					}
				);

		return (
			<div className="theme__sheet-retired-notice">
				<Notice status="warning" isDismissible={ false }>
					{ description }
				</Notice>
			</div>
		);
	};

	renderNotice = () => {
		const { activeThemeId, themeId, name, siteIntent, translate } = this.props;
		const isAIAssembler = siteIntent === SiteIntent.AIAssembler && activeThemeId === 'assembler';
		if ( ! isAIAssembler || themeId === 'assembler' ) {
			return null;
		}

		return (
			<Banner
				icon="notice"
				title={ translate( 'AI Website Builder' ) }
				description={ translate(
					'{{strong}}%(newThemeName)s{{/strong}} is currently not compatible with our AI Website Builder. Changing to this theme means you can no longer use our AI Website Builder on this site.',
					{
						args: { newThemeName: name },
						components: {
							br: <br />,
							strong: <strong />,
						},
					}
				) }
				disableHref
			/>
		);
	};

	renderStagingPaidThemeNotice = () => {
		if ( ! this.shouldRenderForStaging() ) {
			return null;
		}
		const { translate, productionSiteSlug, themeId } = this.props;

		let url = '';
		if ( productionSiteSlug ) {
			url = `/theme/${ themeId }/${ productionSiteSlug }`;
		}

		return (
			<Banner
				disableHref={ url === '' }
				icon="notice"
				href={ url }
				title={ translate( 'Partner themes cannot be purchased on staging sites' ) }
				description={ translate( 'Subscribe to this theme on your production site.' ) }
			/>
		);
	};

	renderOverviewTab = () => {
		const { download, isWpcomTheme, siteSlug, taxonomies, themeTier } = this.props;

		const showDownloadCard = download && 'free' === themeTier?.slug;

		return (
			<div>
				<Card className="theme__sheet-content">{ this.renderDescription() }</Card>
				<div className="theme__sheet-features">
					<ThemeFeaturesCard
						taxonomies={ taxonomies }
						siteSlug={ siteSlug }
						isWpcomTheme={ isWpcomTheme }
						onClick={ this.trackFeatureClick }
					/>
				</div>
				{ showDownloadCard && <ThemeDownloadCard href={ download } /> }
			</div>
		);
	};

	renderSetupTab = () => {
		/* eslint-disable react/no-danger */
		return (
			<div>
				<Card className="theme__sheet-content">
					<div dangerouslySetInnerHTML={ { __html: this.props.supportDocumentation } } />
				</Card>
			</div>
		);
		/* eslint-enable react/no-danger */
	};

	getDefaultOptionLabel = () => {
		const { defaultOption, isActive, isLoggedIn, siteId, translate } = this.props;
		if ( isActive ) {
			return translate( 'Customize site' );
		} else if ( isLoggedIn && siteId ) {
			return translate( 'Activate' );
		}
		return defaultOption.label;
	};

	renderButton = () => {
		const { getUrl, key } = this.props.defaultOption;
		const label = this.getDefaultOptionLabel();
		const placeholder = <span className="theme__sheet-button-placeholder">loading......</span>;
		const {
			isActive,
			isExternallyManagedTheme,
			isLoggedIn,
			tabFilter,
			tier,
			selectedStyleVariationSlug: styleVariationSlug,
			themeType,
			siteCount,
			siteId,
			themeTier,
			retired,
		} = this.props;

		// For retired themes, don't allow any action except if the theme is active, when customising it is allowed.
		const shouldHideButton = retired && ( ! isActive || key !== 'customize' );
		if ( shouldHideButton ) {
			return null;
		}

		if ( ! isActive && this.isBuildFlow() ) {
			const record = ( eventName, properties = {} ) =>
				this.props.recordTracksEvent( eventName, { theme: this.props.themeId, ...properties } );
			return (
				<BuildActions
					studioPrompt={ this.getStudioPrompt() }
					getAgentPrompt={ this.getAgentPrompt }
					onStudioClick={ () => record( 'calypso_theme_sheet_use_theme_studio_click' ) }
					onAgentClick={ ( tool ) =>
						record( 'calypso_theme_sheet_use_theme_agent_open', { tool } )
					}
					onCopyClick={ () => record( 'calypso_theme_sheet_use_theme_prompt_copy' ) }
					onMoreClick={ () => record( 'calypso_theme_sheet_use_theme_more_click' ) }
				/>
			);
		}

		return (
			<Button
				className="theme__sheet-primary-button"
				href={
					getUrl &&
					( key === 'customize' || ! isExternallyManagedTheme || ! isLoggedIn || ! siteId )
						? getUrl( this.props.themeId, {
								tabFilter,
								tierFilter: tier,
								styleVariationSlug,
								themeTier,
							} )
						: null
				}
				onClick={ ( event ) => {
					const action = shouldSelectSite( { isLoggedIn, siteCount, siteId } ) ? 'selectSite' : key;

					this.props.recordTracksEvent( 'calypso_theme_sheet_primary_button_click', {
						theme: this.props.themeId,
						theme_type: themeType,
						theme_tier: themeTier?.slug,
						...( action && { action } ),
					} );

					this.onButtonClick( event );
				} }
				primary
				busy={ this.isRequestingActivatingTheme() }
				disabled={ this.isLoading() }
			>
				{ this.isLoaded() ? label : placeholder }
			</Button>
		);
	};

	// Secondary CTA: when the theme has a matching blueprint archive on
	// blueprintlibrary.wordpress.com (surfaced by the wpcom theme API as
	// has_blueprint / blueprint_id), offer to build a new WoA site from it via the
	// onboarding blueprint flow. Gated by the themes/blueprint-cta feature flag.
	renderBlueprintButton = () => {
		return (
			<BlueprintCtaButton
				// eslint-disable-next-line camelcase -- passed through from the wpcom theme API.
				hasBlueprint={ this.props.has_blueprint }
				// eslint-disable-next-line camelcase -- passed through from the wpcom theme API.
				blueprintId={ this.props.blueprint_id }
				themeId={ this.props.themeId }
				themeType={ this.props.themeType }
				themeTier={ this.props.themeTier }
				isLoading={ this.isLoading() }
				recordTracksEvent={ this.props.recordTracksEvent }
			/>
		);
	};

	dispatchLivePreview() {
		const { siteId, themeId } = this.props;

		this.props.livePreview( siteId, themeId, 'detail' );
	}

	handleEditorWebPreview = async () => {
		const { isAtomic, siteEditorUrl, siteId, themeInstallId } = this.props;

		this.setState( { isRedirectingToEditorWebPreview: true } );

		this.props.recordTracksEvent( 'calypso_theme_sheet_editor_preview_click' );

		this.onBeforeOptionAction();

		this.dispatchLivePreview();

		// For atomic sites, we need to install theme before navigating to site editor
		// If theme is already installed, installation will silently fail, and we just switch to the site-editor.
		try {
			if ( isAtomic ) {
				await this.props.installTheme( themeInstallId, siteId );
			}
			window.location.href = siteEditorUrl;
		} catch ( error ) {
			this.setState( { isRedirectingToEditorWebPreview: false } );
		}
	};

	renderPreviewButton = () => {
		const {
			translate,
			isWpcomTheme,
			isExternallyManagedTheme,
			canUserEditThemeOptions,
			isLivePreviewSupported,
		} = this.props;
		const isExternalLink = ! isWpcomTheme || isExternallyManagedTheme;
		const hasEditorWebPreview = canUserEditThemeOptions && isLivePreviewSupported;

		if ( ! this.shouldRenderPreviewButton() ) {
			return null;
		}

		if ( hasEditorWebPreview ) {
			return (
				<Dropdown
					popoverProps={ { placement: 'bottom-start' } }
					renderToggle={ ( { isOpen, onToggle } ) => (
						<Button
							className="theme__sheet-demo-toggle"
							onClick={ onToggle }
							aria-expanded={ isOpen }
							busy={ this.state.isRedirectingToEditorWebPreview }
							disabled={ this.isLoading() }
						>
							{ translate( 'Preview', {
								context: 'Button to preview a theme',
							} ) }
							<Icon icon={ isOpen ? chevronUp : chevronDown } size={ 16 } />
						</Button>
					) }
					renderContent={ ( { onClose } ) => (
						<NavigableMenu role="menu">
							<MenuItem
								onClick={ ( e ) => {
									onClose();
									this.previewAction( e, 'link', 'preview', 'dropdown' );
								} }
							>
								{ translate( 'Preview with demo content' ) }
								{ isExternalLink && <Icon icon={ external } size={ 16 } /> }
							</MenuItem>
							<MenuItem
								onClick={ () => {
									onClose();
									this.handleEditorWebPreview();
								} }
							>
								{ translate( 'Preview with your content' ) }
							</MenuItem>
						</NavigableMenu>
					) }
				/>
			);
		}

		return (
			<Button
				className="theme__sheet-demo-button"
				onClick={ ( e ) => this.previewAction( e, 'link', 'preview', 'regular' ) }
			>
				{ translate( 'Preview', {
					context: 'Button to preview a theme',
				} ) }
				{ isExternalLink && <Icon icon={ external } size={ 16 } /> }
			</Button>
		);
	};

	renderUnlockStyleButton = () => {
		return (
			<Button
				className="theme__sheet-primary-button"
				primary
				busy={ this.isRequestingActivatingTheme() }
				disabled={ this.isLoading() }
				onClick={ this.onUnlockStyleButtonClick }
			>
				{ this.getDefaultOptionLabel() }
			</Button>
		);
	};

	getSelectedStyleVariation = () => {
		const { selectedStyleVariationSlug, styleVariations } = this.props;
		return styleVariations.find( ( variation ) => variation.slug === selectedStyleVariationSlug );
	};

	getBackLink = () => {
		const { backPath, locale, isLoggedIn } = this.props;
		return localizeThemesPath( backPath, locale, ! isLoggedIn );
	};

	handleBackLinkClick = () => {
		const { themeId } = this.props;
		this.props.recordTracksEvent( 'calypso_theme_sheet_back_click', { theme_name: themeId } );
	};

	getPremiumGlobalStylesEventProps = () => {
		const { selectedStyleVariationSlug, themeId } = this.props;
		return {
			theme_name: themeId,
			style_variation: selectedStyleVariationSlug ?? DEFAULT_GLOBAL_STYLES_VARIATION_SLUG,
		};
	};

	onPremiumGlobalStylesUpgradeModalCheckout = () => {
		this.props.recordTracksEvent(
			'calypso_theme_sheet_global_styles_gating_modal_checkout_button_click',
			this.getPremiumGlobalStylesEventProps()
		);

		const params = new URLSearchParams();
		params.append( 'redirect_to', window.location.href.replace( window.location.origin, '' ) );

		this.setState( { showUnlockStyleUpgradeModal: false } );
		const upgradeToPlan = 'personal';

		page( `/checkout/${ this.props.siteSlug || '' }/${ upgradeToPlan }?${ params.toString() }` );
	};

	onPremiumGlobalStylesUpgradeModalTryStyle = () => {
		this.props.recordTracksEvent(
			'calypso_theme_sheet_global_styles_gating_modal_try_button_click',
			this.getPremiumGlobalStylesEventProps()
		);

		this.setState( { showUnlockStyleUpgradeModal: false } );
		this.onButtonClick();
	};

	onPremiumGlobalStylesUpgradeModalClose = () => {
		this.props.recordTracksEvent(
			'calypso_theme_sheet_global_styles_gating_modal_close_button_click',
			this.getPremiumGlobalStylesEventProps()
		);

		this.setState( { showUnlockStyleUpgradeModal: false } );
	};

	onAtomicThemeActive = () => {
		if ( ! this.state.isAtomicTransferCompleted ) {
			this.setState( {
				isAtomicTransferCompleted: true,
			} );

			const { isAtomic, siteSlug, themeId } = this.props;
			if ( ! isAtomic ) {
				const newSiteSlug = siteSlug.replace( '.wordpress.com', '.wpcomstaging.com' );
				return page( `/theme/${ themeId }/${ newSiteSlug }` );
			}
		}
	};

	onAtomicThemeActiveFailure = ( message ) => {
		this.props.errorNotice( message );
	};

	renderSheet = () => {
		const section = this.validateSection( this.props.section );
		const {
			themeId,
			siteId,
			translate,
			isLoggedIn,
			isThemeActivationSyncStarted,
			successNotice: showSuccessNotice,
		} = this.props;
		const analyticsPath = `/theme/${ themeId }${ section ? '/' + section : '' }${
			siteId ? '/:site' : ''
		}`;
		const analyticsPageTitle = `Themes > Details Sheet${
			section ? ' > ' + titlecase( section ) : ''
		}${ siteId ? ' > Site' : '' }`;

		const { canonicalUrl, description, name: themeName, seo_title, seo_description } = this.props;

		const title = seo_title
			? seo_title
			: translate( '%(themeName)s Theme', {
					args: { themeName },
				} );

		const metas = [
			{ property: 'og:title', content: title },
			{ property: 'og:url', content: canonicalUrl },
			{ property: 'og:image', content: this.props.screenshot },
			{ property: 'og:type', content: 'website' },
			{ property: 'og:site_name', content: 'WordPress.com' },
		];

		if ( seo_description || description ) {
			metas.push( {
				name: 'description',
				property: 'og:description',
				content: decodeEntities( seo_description || description ),
			} );
		}

		if ( this.props.retired ) {
			metas.push( {
				name: 'robots',
				content: 'noindex',
			} );
		}

		const isRemoved = this.isRemoved();
		const columnsClassName = clsx( 'theme__sheet-columns', {
			'is-preview-first': this.isBuildFlow(),
			'is-removed': isRemoved,
		} );

		const navigationItems = [
			{ label: translate( 'Themes' ), href: this.getBackLink(), onClick: this.handleBackLinkClick },
			{ label: title },
		];

		return (
			<Main
				className={ clsx( 'theme__sheet', {
					'is-build-flow': this.isBuildFlow(),
				} ) }
			>
				<QueryCanonicalTheme themeId={ this.props.themeId } siteId={ siteId } />
				<QueryProductsList />
				<QueryUserPurchases />
				{
					siteId && (
						<QuerySitePurchases siteId={ siteId } />
					) /* TODO: Make QuerySitePurchases handle falsey siteId */
				}
				<QuerySitePlans siteId={ siteId } />
				<DocumentHead title={ title } meta={ metas } />
				<PageViewTracker
					path={ analyticsPath }
					title={ analyticsPageTitle }
					properties={ { is_logged_in: isLoggedIn } }
				/>
				<AsyncLoad
					require={ loadGlobalNotices }
					placeholder={ null }
					loadFailureFallback={ null }
					id="notices"
				/>
				{
					siteId && (
						<QueryActiveTheme siteId={ siteId } />
					) /* TODO: Make QueryActiveTheme handle falsey siteId */
				}
				<ThemeSiteSelectorModal
					isOpen={ this.state.isSiteSelectorModalVisible }
					newSiteTheme={
						! this.props.retired && canTryTheme( this.props.stylesheet, this.props.themeTier?.slug )
							? this.props.themeId
							: undefined
					}
					newSiteThemeName={ this.props.name }
					newSiteStyleVariation={ this.getSelectedStyleVariation()?.slug }
					onTrack={ this.props.recordTracksEvent }
					onClose={ ( args ) => {
						this.setState( { isSiteSelectorModalVisible: false } );

						if ( args?.siteTitle ) {
							showSuccessNotice(
								translate( 'You have selected the site {{strong}}%(siteTitle)s{{/strong}}.', {
									args: { siteTitle: args.siteTitle },
									components: { strong: <strong /> },
									comment:
										'On the theme details page, notification shown to the user after they choose one of their sites to activate the selected theme',
								} ),
								{
									button: translate( 'Choose a different site', {
										comment:
											'On the theme details page, notification shown to the user offering them the option to choose a different site before activating the selected theme',
									} ),
									onClick: () => this.setState( { isSiteSelectorModalVisible: true } ),
								}
							);
						}
					} }
				/>
				<NavigationHeader
					navigationItems={ navigationItems }
					compactBreadcrumb={ ! this.state.isWide }
				/>
				{ this.renderRetiredNotice() }
				<div className={ columnsClassName }>
					<div className="theme__sheet-column-header">
						{ this.renderStagingPaidThemeNotice() }
						{ this.renderNotice() }
						{ this.renderHeader() }
					</div>
					<div className="theme__sheet-column-left">{ this.renderSectionContent( section ) }</div>
					{ ! isRemoved && (
						<div className="theme__sheet-column-right">
							{ this.isWebPreviewAvailable() ? this.renderWebPreview() : this.renderScreenshot() }
						</div>
					) }
				</div>
				<ThemePreview />
				<PremiumGlobalStylesUpgradeModal
					checkout={ this.onPremiumGlobalStylesUpgradeModalCheckout }
					tryStyle={ this.onPremiumGlobalStylesUpgradeModalTryStyle }
					closeModal={ this.onPremiumGlobalStylesUpgradeModalClose }
					isOpen={ this.state.showUnlockStyleUpgradeModal }
				/>
				<PerformanceTrackerStop />
				{ isThemeActivationSyncStarted && (
					<SyncActiveTheme
						siteId={ siteId }
						themeId={ themeId }
						onAtomicThemeActive={ this.onAtomicThemeActive }
						onFailure={ this.onAtomicThemeActiveFailure }
					/>
				) }
				<EligibilityWarningModal />
				{ this.state.isActivationModalVisible && (
					<ActivationModal
						themeId={ themeId }
						siteId={ siteId }
						source="details"
						styleVariation={ this.getSelectedStyleVariation() }
						onClose={ this.closeActivationModal }
					/>
				) }
			</Main>
		);
	};

	render() {
		if ( this.props.error ) {
			return <ThemeNotFoundError />;
		}

		return this.renderSheet();
	}
}

const withSiteGlobalStylesStatus = createHigherOrderComponent( ( Wrapped ) => {
	const WithSiteGlobalStylesStatusComponent = ( props ) => {
		const { siteId } = props;
		const { shouldLimitGlobalStyles } = useSiteGlobalStylesStatus( siteId );

		return <Wrapped { ...props } shouldLimitGlobalStyles={ shouldLimitGlobalStyles } />;
	};
	WithSiteGlobalStylesStatusComponent.displayName = 'WithSiteGlobalStylesStatus';
	return WithSiteGlobalStylesStatusComponent;
}, 'withSiteGlobalStylesStatus' );

const ConnectedThemeSheet = connectOptions( ThemeSheet );

const ThemeSheetWithOptions = ( props ) => {
	const {
		siteId,
		canInstallPlugins,
		canInstallThemes,
		canInstallCommunityThemes,
		isActive,
		isLoggedIn,
		isPremium,
		isThemePurchased,
		isStandaloneJetpack,
		demoUrl,
		showTryAndCustomize,
		isThemeInstalled,
		isBundledSoftwareSet,
		isExternallyManagedTheme,
		isSiteEligibleForManagedExternalThemes,
		isMarketplaceThemeSubscribed,
		isSiteWooExpressFreeTrial,
		isThemeBundleWooCommerce,
	} = props;
	const isThemeAllowed = useIsThemeAllowedOnSite( siteId, props.themeId );
	const themeTier = useThemeTierForTheme( props.themeId );
	let defaultOption;
	let secondaryOption = 'tryandcustomize';
	const needsJetpackPlanUpgrade = isStandaloneJetpack && isPremium && ! isThemePurchased;
	const activeThemeId = useSelector( ( state ) => getActiveTheme( state, siteId ) );
	const siteIntent = useSiteOption( 'site_intent' );

	if ( ! showTryAndCustomize ) {
		secondaryOption = null;
	}

	if ( ! isLoggedIn || ! siteId ) {
		defaultOption = 'signup';
		secondaryOption = null;
	} else if ( isActive ) {
		defaultOption = 'customize';
	} else if ( needsJetpackPlanUpgrade ) {
		defaultOption = 'upgradePlan';
	} else if ( isExternallyManagedTheme && ! isSiteEligibleForManagedExternalThemes ) {
		defaultOption = 'upgradePlanForExternallyManagedThemes';
	} else if (
		isExternallyManagedTheme &&
		isSiteEligibleForManagedExternalThemes &&
		! isMarketplaceThemeSubscribed &&
		! isThemeInstalled
	) {
		defaultOption = 'subscribe';
	} else if ( ( isPremium && ! isThemePurchased && ! isBundledSoftwareSet ) || ! isThemeAllowed ) {
		defaultOption = 'purchase';
	} else if (
		! canInstallPlugins &&
		isBundledSoftwareSet &&
		! ( isSiteWooExpressFreeTrial && isThemeBundleWooCommerce )
	) {
		defaultOption = 'upgradePlanForBundledThemes';
	}
	// isWporgTheme is true for some free themes we offer, so we need to check the tier instead.
	else if (
		( themeTier === 'community' || themeTier?.slug === 'community' ) &&
		( ! canInstallThemes || ! canInstallCommunityThemes )
	) {
		defaultOption = 'upgradePlanForDotOrgThemes';
	} else {
		defaultOption = 'activate';
	}

	return withColorScheme(
		<ConnectedThemeSheet
			{ ...props }
			themeTier={ themeTier }
			isThemeAllowed={ isThemeAllowed }
			demo_uri={ demoUrl }
			siteId={ siteId }
			defaultOption={ defaultOption }
			secondaryOption={ secondaryOption }
			source="showcase-sheet"
			activeThemeId={ activeThemeId }
			siteIntent={ siteIntent }
		/>,
		{
			bodyClass: 'is-themes-dark-mode',
			enabled: props.isThemesColorSchemeEnabled,
			Provider: ClassicColorSchemeProvider,
		}
	);
};

export default connect(
	( state, { id, isSiteRoute } ) => {
		const themeId = id;
		const isLoggedIn = isUserLoggedIn( state );
		const site = getSelectedSite( state );
		const productionSiteId = site ? getProductionSiteId( site ) : null;
		const siteId = getSelectedSiteId( state );
		const siteSlug = getSiteSlug( state, siteId );
		const isWpcomTheme = isThemeWpcom( state, themeId );
		const backPath = getBackPath( state );
		const theme = getCanonicalTheme( state, siteId, themeId );
		const error = theme
			? false
			: getThemeRequestErrors( state, themeId, 'wpcom' ) ||
				getThemeRequestErrors( state, themeId, siteId );
		const englishUrl = 'https://wordpress.com' + getThemeDetailsUrl( state, themeId );

		const isAtomic = isSiteAutomatedTransfer( state, siteId );
		const themePreviewId = isAtomic
			? getThemeIdFromStylesheet( theme?.stylesheet )
			: theme?.stylesheet;
		const dashboardLink =
			typeof window !== 'undefined'
				? `${ window.location.pathname }${ window.location.search }`.replace( /^\/+/, '/' )
				: '';
		const siteEditorUrl = getSiteEditorUrl( state, siteId, {
			wp_theme_preview: themePreviewId,
			wpcom_dashboard_link: dashboardLink,
		} );
		const themeInstallId = isAtomic ? suffixThemeIdForInstall( state, siteId, themeId ) : null;
		const currentPlan = getCurrentPlan( state, siteId );
		const isFreePlan = currentPlan?.productSlug === 'free_plan';
		const isWpcomStaging = isSiteWpcomStaging( state, siteId );
		const productionSite = getProductionSiteForWpcomStaging( state, siteId );
		const productionSiteSlug = getSiteSlug( state, productionSite?.ID );
		const isJetpack = isJetpackSite( state, siteId );
		const isStandaloneJetpack = isJetpack && ! isAtomic;

		const isExternallyManagedTheme = getIsExternallyManagedTheme( state, theme?.id );
		const isLoading =
			getIsLoadingCart( state ) ||
			( isExternallyManagedTheme && Object.values( getProductsList( state ) ).length === 0 );

		const isMarketplaceThemeSubscribed =
			isExternallyManagedTheme &&
			getIsMarketplaceThemeSubscribed( state, theme?.id, productionSiteId || siteId );

		const canUserEditThemeOptions = canCurrentUser( state, siteId, 'edit_theme_options' );
		const isLivePreviewSupported = getIsLivePreviewSupported( state, themeId, siteId );

		const queryArgs = getCurrentQueryArguments( state );

		return {
			...theme,
			themeId,
			shouldShowActivationModal: shouldShowActivationModal( state, siteId, themeId ),
			error,
			siteId,
			siteSlug,
			backPath,
			tabFilter: queryArgs?.tab_filter,
			isWpcomTheme,
			isWpcomStaging,
			productionSiteSlug,
			isLoggedIn,
			isThemesColorSchemeEnabled: shouldEnableThemesColorScheme( {
				isSiteRoute,
				isLoggedIn,
			} ),
			siteCount: getCurrentUserSiteCount( state ),
			isActive: isThemeActive( state, themeId, siteId ),
			isAtomic,
			isFreePlan,
			isStandaloneJetpack,
			isVip: isVipSite( state, siteId ),
			isPremium: isThemePremium( state, themeId ),
			isThemeInstalled: !! getTheme( state, siteId, themeId ),
			isThemePurchased: isPremiumThemeAvailable( state, themeId, siteId ),
			isBundledSoftwareSet: doesThemeBundleSoftwareSet( state, themeId ),
			isThemeBundleWooCommerce: isThemeWooCommerce( state, themeId ),
			isSiteWooExpressFreeTrial: isSiteOnECommerceTrial( state, siteId ),
			isSiteBundleEligible: isSiteEligibleForBundledSoftware( state, siteId ),
			showTryAndCustomize: shouldShowTryAndCustomize( state, themeId, siteId ),
			canInstallPlugins: siteHasFeature( state, siteId, WPCOM_FEATURES_INSTALL_PLUGINS ),
			canInstallThemes: siteHasFeature( state, siteId, FEATURE_INSTALL_THEMES ),
			canInstallCommunityThemes: siteHasFeature( state, siteId, WPCOM_FEATURES_COMMUNITY_THEMES ),
			canUserUploadThemes: siteHasFeature( state, siteId, FEATURE_UPLOAD_THEMES ),
			// Remove the trailing slash because the page URL doesn't have one either.
			canonicalUrl: localizeUrl( englishUrl, getLocaleSlug(), false ).replace( /\/$/, '' ),
			demoUrl: getThemeDemoUrl( state, themeId, siteId ),
			isWPForTeamsSite: isSiteWPForTeams( state, siteId ),
			softLaunched: theme?.soft_launched,
			styleVariations: theme?.style_variations || [],
			selectedStyleVariationSlug: queryArgs?.style_variation,
			isExternallyManagedTheme,
			isSiteEligibleForManagedExternalThemes: getIsSiteEligibleForManagedExternalThemes(
				state,
				siteId
			),
			isLoading,
			isMarketplaceThemeSubscribed,
			isThemeActivationSyncStarted: getIsThemeActivationSyncStarted( state, siteId, themeId ),
			canUserEditThemeOptions,
			siteEditorUrl,
			themeInstallId,
			isLivePreviewSupported,
			themeType: getThemeType( state, themeId ),
			isActivatingTheme: getIsActivatingTheme( state, siteId ),
			isInstallingTheme: getIsInstallingTheme( state, themeId, siteId ),
			hasActivatedTheme: getHasActivatedTheme( state, siteId ),
			isThemeCommercial: !! theme?.is_commercial,
			commercialThemeExternalSupportUrl: theme?.external_support_url || null,
		};
	},
	{
		installTheme,
		setThemePreviewOptions,
		successNotice,
		recordTracksEvent,
		themeStartActivationSync: themeStartActivationSyncAction,
		errorNotice,
		livePreview,
	}
)(
	withCompleteLaunchpadTasksWithNotice(
		withSiteGlobalStylesStatus( localize( ThemeSheetWithOptions ) )
	)
);
