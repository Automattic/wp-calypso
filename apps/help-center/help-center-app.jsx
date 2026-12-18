/* global __i18n_text_domain__ */
import './config';
import { identifyUser } from '@automattic/calypso-analytics';
import HelpCenter from '@automattic/help-center';
import {
	announceEmbeddedFrame,
	connectHelpCenterEmbedApp,
	isMemberSite,
} from '@automattic/help-center/src/embed/app';
import { openLinksInNewTab } from '@automattic/help-center/src/embed/links';
import { getEmbedMode } from '@automattic/help-center/src/embed/protocol';
import { useEmbeddedHelpCenter } from '@automattic/help-center/src/embed/use-embedded-help-center';
import { isLocaleRtl, isTranslatedIncompletely, localizeUrl } from '@automattic/i18n-utils';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as i18n from '@wordpress/i18n';
import { createRoot } from 'react-dom/client';
import wpcomRequest, { requestAllBlogsAccess } from 'wpcom-proxy-request';
import '@wordpress/components/build-style/style.css';
import './help-center.scss';
import './help-center-app.scss';

/**
 * The Help Center on a page of its own, served from WordPress.com. A site shows it in a frame,
 * or opens it in a window, so it runs on the visitor's own WordPress.com session.
 */

// Before anything asynchronous: a page that frames this one waits for it.
announceEmbeddedFrame();
// Nothing else is on this page, so a link that loaded here would take the Help Center away.
openLinksInNewTab();

const mode = getEmbedMode();
const params = new URLSearchParams( window.location.search );
const siteId = Number( params.get( 'siteId' ) ) || undefined;
// What a window opens on. A frame is told by the page that shows it.
const windowIntent = {
	link: params.get( 'link' ),
	postId: params.get( 'postId' ),
	chat: params.has( 'chat' ),
};
const queryClient = new QueryClient();
const LOGIN_KEY = 'help-center-app-login';
// Read while the bundle runs: the page versions it with a query string, which the language files
// share, so a new release doesn't load a cached older file.
const buildVersion = document.currentScript ? new URL( document.currentScript.src ).search : '';

function loadTranslations( locale ) {
	if ( locale === 'en' ) {
		return Promise.resolve( true );
	}

	// The language files call `wp.i18n.setLocaleData`, as they do on a WordPress page.
	window.wp = { ...window.wp, i18n };

	return new Promise( ( resolve ) => {
		const script = document.createElement( 'script' );
		script.src = `https://widgets.wp.com/help-center/languages/${ locale }-v1.js${ buildVersion }`;
		script.onload = () => resolve( true );
		// English is better than no Help Center.
		script.onerror = () => resolve( false );
		document.head.append( script );
	} );
}

function setDirection( locale ) {
	document.documentElement.lang = locale === 'sr_latin' ? 'sr-Latn' : locale.replace( '_', '-' );

	if ( ! isLocaleRtl( locale ) ) {
		return;
	}

	document.documentElement.dir = 'rtl';
	const style = document.querySelector( 'link[rel="stylesheet"][href*="help-center-app.css"]' );
	style?.setAttribute(
		'href',
		style.href.replace( 'help-center-app.css', 'help-center-app.rtl.css' )
	);
}

/**
 * Sends a window that can't start the Help Center to log in, once, and otherwise to the support site.
 */
function leaveWindow( error ) {
	// Without storage a second try looks like the first, so only the support site is safe from a loop.
	let hasTriedLogin = true;

	try {
		hasTriedLogin = !! window.sessionStorage.getItem( LOGIN_KEY );
		window.sessionStorage.setItem( LOGIN_KEY, '1' );
	} catch {}

	window.location.assign(
		error?.error === 'authorization_required' && ! hasTriedLogin
			? 'https://wordpress.com/log-in?redirect_to=' + encodeURIComponent( window.location.href )
			: localizeUrl( 'https://wordpress.com/support/' )
	);
}

function App( { user, site, locale } ) {
	const embedded = useEmbeddedHelpCenter( { mode, site, intent: windowIntent } );

	if ( ! embedded.isReady ) {
		return null;
	}

	return (
		<QueryClientProvider client={ queryClient }>
			<HelpCenter
				locale={ locale }
				sectionName={ embedded.context?.sectionName || 'wp-admin' }
				currentRoute={ embedded.context?.currentRoute }
				selectedBlock={ embedded.context?.selectedBlock }
				currentUser={ user }
				site={ site }
				hasPurchases={ false }
				onboardingUrl="https://wordpress.com/start"
				handleClose={ embedded.handleClose }
				fullScreen
				hasPanelControls={ mode === 'iframe' }
			/>
		</QueryClientProvider>
	);
}

async function boot() {
	let user;
	let site;

	try {
		// WordPress.com only answers for the whole account once the page asks, as Calypso does.
		await requestAllBlogsAccess();
		[ user, site ] = await Promise.all( [
			wpcomRequest( { path: '/me', apiVersion: '1.1' } ),
			siteId
				? wpcomRequest( { path: `/sites/${ siteId }`, apiVersion: '1.1' } ).catch( () => undefined )
				: undefined,
		] );
	} catch ( error ) {
		// Mostly no session: the browser keeps WordPress.com's cookies from a frame.
		if ( mode === 'iframe' ) {
			connectHelpCenterEmbedApp( { mode, isHostAllowed: () => false } );
		} else {
			leaveWindow( error );
		}
		return;
	}

	try {
		window.sessionStorage.removeItem( LOGIN_KEY );
	} catch {}

	// Without a site of the visitor's, a frame says it can't run and a window helps with no site.
	site = isMemberSite( site ) ? site : undefined;

	// A WordPress page identifies its user to Tracks itself; this one has to.
	identifyUser( user );

	// Support links and guide search take the locale from the loaded file, so these load their parent's:
	// support links have no `zh-sg` pages, and `el-po`'s file names no language.
	const userLanguage = ( user.locale_variant || user.language || 'en' ).toLowerCase();
	const language = { 'zh-sg': 'zh-cn', 'el-po': 'el' }[ userLanguage ] ?? userLanguage;
	let locale =
		user.use_fallback_for_incomplete_languages && isTranslatedIncompletely( language )
			? 'en'
			: language;

	// Variants without a file of their own, such as `de-at`, use their base language's.
	const baseLocale = locale.split( /[-_]/ )[ 0 ];
	if ( ! ( await loadTranslations( locale ) ) && baseLocale !== locale ) {
		locale = baseLocale;
		await loadTranslations( locale );
	}
	setDirection( locale );
	document.title = i18n.__( 'Help Center', __i18n_text_domain__ );

	createRoot( document.getElementById( 'help-center-app' ) ).render(
		<App user={ user } site={ site } locale={ locale } />
	);
}

boot();
