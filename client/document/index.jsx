import { parse } from 'path';
import config from '@automattic/calypso-config';
import { WordPressLogo } from '@automattic/components';
import { isLocaleRtl } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import clsx from 'clsx';
import { useMemo, Component } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import A4ALogo from 'calypso/a8c-for-agencies/components/a4a-logo';
import EnvironmentBadge, {
	Branch,
	AccountSettingsHelper,
	AuthHelper,
	PreferencesHelper,
	FeaturesHelper,
	ReactQueryDevtoolsHelper,
	RtlCssDisabledHelper,
	StoreSandboxHelper,
	BlackboxHelper,
} from 'calypso/components/environment-badge';
import Head from 'calypso/components/head';
import JetpackLogo from 'calypso/components/jetpack-logo';
import Loading from 'calypso/components/loading';
import WooCommerceLogo from 'calypso/components/woocommerce-logo';
import { InitialOmnibar } from 'calypso/dashboard/app/omnibar/omnibar';
import { A4AOmnibarHomeIcon } from 'calypso/dashboard/app-a4a/omnibar-home-icon';
import { A4A_DASHBOARD_SECTION_DEFINITION } from 'calypso/dashboard/app-a4a/section';
import { DOTCOM_DASHBOARD_SECTION_DEFINITION } from 'calypso/dashboard/app-dotcom/section';
import isDashboardEnv from 'calypso/dashboard/utils/is-dashboard-env';
import { WooTopBarLogo } from 'calypso/landing/stepper/declarative-flow/internals/components/woo-top-bar-logo';
import isA8CForAgencies from 'calypso/lib/a8c-for-agencies/is-a8c-for-agencies';
import { isGravPoweredOAuth2Client, isWooOAuth2Client } from 'calypso/lib/oauth2-clients';
import { getCachedRuntimeStyles } from 'calypso/server/render/runtime-styles';
import { jsonLdStringifyForHtml, jsonStringifyForHtml } from 'calypso/server/sanitize';
import { initialClientsData, gravatarClientData } from 'calypso/state/oauth2-clients/reducer';
import { isBilmurSpaEnabled, getCalypsoApp } from './utils/bilmur';
import { chunkCssLinks } from './utils/chunk';

class Document extends Component {
	render() {
		const {
			accountSettingsHelper,
			app,
			authHelper,
			badge,
			branchName,
			buildTimestamp,
			chunkFiles,
			clientData,
			commitChecksum,
			commitSha,
			entrypoint,
			entrypointName,
			env,
			featuresHelper,
			feedbackURL,
			head,
			i18nLocaleScript,
			initialQueryState,
			initialReduxState,
			inlineScriptNonce,
			isSupportSession,
			isSSP,
			lang,
			languageRevisions,
			manifests,
			params,
			preferencesHelper,
			path,
			query,
			reactQueryDevtoolsHelper,
			renderedLayout,
			runtimeStyles,
			dashboard,
			sectionGroup,
			sectionName,
			storeSandboxHelper,
			structuredData,
			blackboxHelper,
			subscriptionManagementSubkey,
			target,
			user,
			useTranslationChunks,
			showStepContainerV2Loader,
			isPlaygroundWoo,
			useViteDevServer,
		} = this.props;

		const theme = config( 'theme' );
		const isRTL = isLocaleRtl( lang );
		const isDevelopmentEnv = app?.isDevelopmentEnv || env === 'development';
		const shouldBuildRtlCss = ! isDevelopmentEnv || process.env.BUILD_RTL_CSS === 'true';
		const isRtlCssDisabled = isDevelopmentEnv && ! shouldBuildRtlCss;
		const shouldUseRtlCss = isRTL && shouldBuildRtlCss;

		const installedChunks = entrypoint.js
			.concat( chunkFiles.js )
			.map( ( chunk ) => parse( chunk ).name );

		const inlineScript =
			`var COMMIT_SHA = ${ jsonStringifyForHtml( commitSha ) };\n` +
			`var BUILD_TIMESTAMP = ${ jsonStringifyForHtml( buildTimestamp ) };\n` +
			`var BUILD_TARGET = ${ jsonStringifyForHtml( target ) };\n` +
			( user ? `var currentUser = ${ jsonStringifyForHtml( user ) };\n` : '' ) +
			( subscriptionManagementSubkey
				? `var subscriptionManagementSubkey = ${ jsonStringifyForHtml(
						subscriptionManagementSubkey
					) };\n`
				: '' ) +
			( isSupportSession ? 'var isSupportSession = true;\n' : '' ) +
			( isSSP ? 'var isSSP = true;\n' : '' ) +
			( app ? `var app = ${ jsonStringifyForHtml( app ) };\n` : '' ) +
			( initialReduxState
				? `var initialReduxState = ${ jsonStringifyForHtml( initialReduxState ) };\n`
				: '' ) +
			( initialQueryState
				? `var initialQueryState = ${ jsonStringifyForHtml( initialQueryState ) };\n`
				: '' ) +
			( clientData ? `var configData = ${ jsonStringifyForHtml( clientData ) };\n` : '' ) +
			( languageRevisions
				? `var languageRevisions = ${ jsonStringifyForHtml( languageRevisions ) };\n`
				: '' ) +
			`var RTL_CSS_ENABLED = ${ jsonStringifyForHtml( shouldBuildRtlCss ) };\n` +
			`var installedChunks = ${ jsonStringifyForHtml( installedChunks ) };\n` +
			// Inject the locale if we can get it from the route via `getLanguageRouteParam`
			( params && params.hasOwnProperty( 'lang' )
				? `var localeFromRoute = ${ jsonStringifyForHtml( params.lang ?? '' ) };\n`
				: '' );

		const calypsoApp = getCalypsoApp( entrypointName );

		const isDashboardSection =
			sectionName === DOTCOM_DASHBOARD_SECTION_DEFINITION.name ||
			sectionName === A4A_DASHBOARD_SECTION_DEFINITION.name;

		const isDashboardOmnibarPage =
			( isDashboardEnv() || env === 'development' ) &&
			( sectionName === DOTCOM_DASHBOARD_SECTION_DEFINITION.name ||
				sectionName === A4A_DASHBOARD_SECTION_DEFINITION.name );

		// Hostname overrides only reach the request's client data, not the base config.
		let headTitle = isDashboardSection ? ( clientData?.site_name ?? head.title ) : head.title;
		let headFaviconUrl = clientData?.favicon_url;
		let isWCCOM = false;

		// To customize the page title and favicon for Gravatar-related login pages.
		if ( sectionName === 'login' && typeof query?.redirect_to === 'string' ) {
			const searchParams = new URLSearchParams( query.redirect_to.split( '?' )[ 1 ] );
			// To cover the case where the `client_id` is not provided, e.g. /log-in/link/use
			const oauth2Client = initialClientsData[ searchParams.get( 'client_id' ) ] || {};

			switch ( true ) {
				case isGravPoweredOAuth2Client( oauth2Client ):
					headTitle = oauth2Client.title;
					headFaviconUrl = oauth2Client.favicon;
					break;
				case query?.gravatar_flow:
					// Use Gravatar's favicon + title for the Gravatar-related OAuth2 clients in SSR.
					headTitle = gravatarClientData.title;
					headFaviconUrl = gravatarClientData.favicon;
					break;
				case isWooOAuth2Client( oauth2Client ):
					isWCCOM = true;
					headTitle = oauth2Client.title;
					headFaviconUrl = oauth2Client.favicon;
					break;
			}
		}

		const loadingPlaceholderProps = {
			app,
			dashboard,
			sectionName,
			isWCCOM,
			isOneTapAuth: !! query?.oneTapAuth,
			isWooCommerceQrLoginAuthCheck:
				path === '/me/security/qr-login' && query?.origin === 'woocommerce',
			showStepContainerV2Loader,
			isPlaygroundWoo,
		};
		// Without a server-rendered layout, the loading placeholder is the only markup, and it
		// renders the same for the same props. Of `app`, it only reads the mobile-app flags; the
		// rest varies per visitor.
		const placeholderKey = JSON.stringify( {
			...loadingPlaceholderProps,
			app: { isWpMobileApp: app?.isWpMobileApp, isWcMobileApp: app?.isWcMobileApp },
		} );
		const headRuntimeStyles = renderedLayout
			? runtimeStyles
			: getCachedRuntimeStyles( `placeholder:${ placeholderKey }`, () =>
					renderToStaticMarkup( <LoadingPlaceholder { ...loadingPlaceholderProps } /> )
				);

		return (
			<html lang={ lang } dir={ isRTL ? 'rtl' : 'ltr' }>
				<Head
					title={ headTitle }
					branchName={ branchName }
					inlineScriptNonce={ inlineScriptNonce }
					faviconUrl={ headFaviconUrl }
					faviconBrand={ clientData?.favicon_brand }
					allowZoom={ isDashboardSection }
					// Firefox can reuse the anonymous REST proxy prefetch after login; see https://github.com/Automattic/wp-calypso/pull/111842.
					shouldPrefetchRestProxy={ ! app?.isFirefox }
				>
					{ head.metas.map( ( props, index ) => (
						<meta { ...props } key={ index } />
					) ) }
					{ /* `bilmur-spa` looks its configuration up by this `id`. */ }
					{ isBilmurSpaEnabled() && (
						<meta
							id="bilmur"
							property="bilmur:data"
							content=""
							data-provider="wordpress.com"
							data-service="calypso"
							data-customproperties={ `{"calypso_app": "${ calypsoApp }"}` }
							data-site-tz="Etc/UTC"
						/>
					) }
					{ head.links.map( ( props, index ) => (
						<link { ...props } key={ index } />
					) ) }
					{ structuredData && (
						<script
							type="application/ld+json"
							// eslint-disable-next-line react/no-danger
							dangerouslySetInnerHTML={ { __html: jsonLdStringifyForHtml( structuredData ) } }
						/>
					) }
					{ useViteDevServer && renderedLayout && (
						<HideUntilStyled inlineScriptNonce={ inlineScriptNonce } />
					) }
					{ chunkCssLinks( entrypoint, shouldUseRtlCss ) }
					{ chunkCssLinks( chunkFiles, shouldUseRtlCss ) }
					{ chunkFiles.js.map( ( chunk ) => (
						<link key={ chunk } rel="preload" as="script" href={ chunk } />
					) ) }
					{ /* Last, where the client would inject them; it skips hashes already present. */ }
					{ headRuntimeStyles?.map( ( [ hash, css ] ) => (
						<style
							key={ hash }
							data-wp-hash={ hash }
							// eslint-disable-next-line react/no-danger
							dangerouslySetInnerHTML={ { __html: css.replace( /<\/style/gi, '<\\/style' ) } }
						/>
					) ) }
				</Head>
				<body
					className={ clsx( {
						rtl: isRTL,
						'color-scheme': config.isEnabled( 'me/account/color-scheme-picker' ),
						[ 'theme-' + theme ]: theme,
						[ 'is-group-' + sectionGroup ]: sectionGroup,
						[ 'is-section-' + sectionName ]: sectionName,
						'is-mobile-app-view': app?.isWpMobileApp || app?.isWcMobileApp,
					} ) }
				>
					{ /* eslint-disable wpcalypso/jsx-classname-namespace, react/no-danger */ }
					{ isDashboardOmnibarPage && (
						<div id="wpcom-omnibar">
							<InitialOmnibar
								user={ user }
								homeIcon={ dashboard === 'a4a' ? <A4AOmnibarHomeIcon /> : undefined }
								isSupportSession={ isSupportSession }
							/>
						</div>
					) }
					{ renderedLayout ? (
						<div
							id="wpcom"
							className="wpcom-site"
							data-calypso-ssr="true"
							dangerouslySetInnerHTML={ {
								__html: renderedLayout,
							} }
						/>
					) : (
						<div id="wpcom" className="wpcom-site">
							<div
								className={ clsx( 'layout', {
									[ 'is-group-' + sectionGroup ]: sectionGroup,
									[ 'is-section-' + sectionName ]: sectionName,
								} ) }
							>
								<div className="layout__content">
									<LoadingPlaceholder { ...loadingPlaceholderProps } />
								</div>
							</div>
						</div>
					) }
					{ badge && (
						<EnvironmentBadge badge={ badge } feedbackURL={ feedbackURL }>
							{ reactQueryDevtoolsHelper && <ReactQueryDevtoolsHelper /> }
							{ accountSettingsHelper && <AccountSettingsHelper /> }
							{ preferencesHelper && <PreferencesHelper /> }
							{ featuresHelper && <FeaturesHelper /> }
							{ authHelper && <AuthHelper /> }
							{ storeSandboxHelper && <StoreSandboxHelper /> }
							{ blackboxHelper && <BlackboxHelper /> }
							{ isRtlCssDisabled && <RtlCssDisabledHelper /> }
							{ branchName && (
								<Branch branchName={ branchName } commitChecksum={ commitChecksum } />
							) }
						</EnvironmentBadge>
					) }

					<script
						type="text/javascript"
						nonce={ inlineScriptNonce }
						dangerouslySetInnerHTML={ {
							__html: inlineScript,
						} }
					/>
					{ i18nLocaleScript && ! useTranslationChunks && (
						<script nonce={ inlineScriptNonce } src={ i18nLocaleScript } />
					) }
					{ /*
					 * inline manifest in production, but reference by url for development.
					 * this lets us have the performance benefit in prod, without breaking HMR in dev
					 * since the manifest needs to be updated on each save
					 */ }
					{ env === 'development' && ! useViteDevServer && (
						<script nonce={ inlineScriptNonce } src={ `/calypso/${ target }/runtime.js` } />
					) }
					{ env !== 'development' &&
						manifests.map( ( manifest, index ) => (
							<script
								key={ `manifest-${ index }` }
								nonce={ inlineScriptNonce }
								dangerouslySetInnerHTML={ {
									__html: manifest,
								} }
							/>
						) ) }

					{ entrypoint?.language?.manifest && (
						<script nonce={ inlineScriptNonce } src={ entrypoint.language.manifest } />
					) }

					{ ( entrypoint?.language?.translations || [] ).map( ( translationChunk ) => (
						<script key={ translationChunk } nonce={ inlineScriptNonce } src={ translationChunk } />
					) ) }

					{ useViteDevServer && (
						<script nonce={ inlineScriptNonce } type="module" src="/@vite/client" />
					) }
					{ useViteDevServer && (
						<script nonce={ inlineScriptNonce } type="module" src="/@calypso/react-preamble.js" />
					) }
					{ entrypoint.js.map( ( asset ) => (
						<script
							key={ asset }
							nonce={ inlineScriptNonce }
							type={ useViteDevServer ? 'module' : undefined }
							src={ asset }
						/>
					) ) }
					<script
						nonce={ inlineScriptNonce }
						dangerouslySetInnerHTML={ {
							__html: `
						 (function() {
							if ( window.console && window.configData && 'development' !== window.configData.env ) {
								console.log( "%cSTOP!", "color:#f00;font-size:xx-large" );
								console.log(
									"%cWait! This browser feature runs code that can alter your website or its security, " +
									"and is intended for developers. If you've been told to copy and paste something here " +
									"to enable a feature, someone may be trying to compromise your account. Please make " +
									"sure you understand the code and trust the source before adding anything here.",
									"font-size:large;"
								);
							}
						})();
						 `,
						} }
					/>
					<script
						nonce={ inlineScriptNonce }
						dangerouslySetInnerHTML={ {
							__html: `
							if ('serviceWorker' in navigator) {
								window.addEventListener('load', async function() {
									try {
										await navigator.serviceWorker.register('/service-worker.js');
									} catch ( err ) {
										console.error( 'Error registering service worker', err );
									}
								});
							}
						 `,
						} }
					/>
					<noscript className="wpcom-site__global-noscript">
						Please enable JavaScript in your browser to enjoy WordPress.com.
					</noscript>
					{ /* eslint-enable wpcalypso/jsx-classname-namespace, react/no-danger */ }
				</body>
			</html>
		);
	}
}

/**
 * Vite injects a section's styles as its modules run, so server-rendered markup would paint
 * unstyled until then. This hides the markup until the client calls
 * `revealServerRenderedMarkup()`. It shows anyway if the page throws or one of its entries fails
 * to load, or if the client still hasn't rendered 10 seconds after the entries ran. Failed
 * third-party scripts and rejected promises don't count: an ad blocker causes both on every load.
 * Without JavaScript, nothing is hidden.
 */
function HideUntilStyled( { inlineScriptNonce } ) {
	const script = `
		( function () {
			var root = document.documentElement;
			function reveal() {
				root.removeAttribute( 'data-calypso-unstyled' );
			}
			root.setAttribute( 'data-calypso-unstyled', '' );
			addEventListener( 'DOMContentLoaded', function () {
				setTimeout( reveal, 10000 );
			} );
			addEventListener( 'error', function ( event ) {
				if ( event instanceof ErrorEvent || event.target.type === 'module' ) {
					reveal();
				}
			}, true );
		} )();
	`;
	return (
		<>
			<style>{ '[data-calypso-unstyled] #wpcom { opacity: 0; }' }</style>
			{ /* eslint-disable-next-line react/no-danger */ }
			<script nonce={ inlineScriptNonce } dangerouslySetInnerHTML={ { __html: script } } />
		</>
	);
}

function LoadingPlaceholder( {
	app,
	dashboard,
	sectionName,
	isWCCOM,
	isOneTapAuth,
	isWooCommerceQrLoginAuthCheck,
	showStepContainerV2Loader,
	isPlaygroundWoo,
} ) {
	const shouldNotShowLoadingLogo =
		sectionName === 'checkout' ||
		sectionName === 'stepper' ||
		sectionName === 'signup' ||
		isOneTapAuth ||
		isWooCommerceQrLoginAuthCheck;

	const stepContainerV2Context = useMemo(
		() => ( {
			flowName: '',
			stepName: '',
			recordTracksEvent: () => {},
			logo: isPlaygroundWoo ? <WooTopBarLogo /> : null,
		} ),
		[ isPlaygroundWoo ]
	);

	if ( shouldNotShowLoadingLogo ) {
		return showStepContainerV2Loader || isOneTapAuth ? (
			<Step.StepContainerV2Provider value={ stepContainerV2Context }>
				<Step.Loading />
			</Step.StepContainerV2Provider>
		) : (
			<Loading className="wpcom-loading__boot" />
		);
	}

	// Dashboard apps render their own loading logo in the dashboard Root after
	// hydration. Skipping the SSR logo avoids a double-render with positional
	// jitter between the SSR and Root containers.
	if ( dashboard ) {
		return null;
	}

	const LoadingLogo = chooseLoadingLogo( {
		isWpMobileApp: app?.isWpMobileApp,
		isWcMobileApp: app?.isWcMobileApp,
		isWCCOM,
	} );
	return <LoadingLogo size={ 72 } className="wpcom-site__logo" />;
}

function chooseLoadingLogo( { isWpMobileApp, isWcMobileApp, isWCCOM } ) {
	if ( isWcMobileApp || isWCCOM ) {
		return WooCommerceLogo;
	}

	if ( config.isEnabled( 'jetpack-cloud' ) || isWpMobileApp ) {
		return JetpackLogo;
	}

	if ( isA8CForAgencies() ) {
		return A4ALogo;
	}

	return WordPressLogo;
}

export default Document;
