import page from '@automattic/calypso-router';
import {
	makeLayout,
	render as clientRender,
	redirectToMultiSiteDashboard,
} from 'calypso/controller';
import { recordSiftScienceUser } from 'calypso/lib/siftscience';
import {
	navigation,
	siteSelection,
	sites,
	wpForTeamsGeneralNotSupportedRedirect,
	stagingSiteNotSupportedRedirect,
	a4aDevSiteNotSupportedRedirect,
	noSite,
} from 'calypso/my-sites/controller';
import getSelectedSiteSlug from 'calypso/state/ui/selectors/get-selected-site-slug';
import domainsController from './controller';
import domainManagementController from './domain-management/controller';
import { registerDomainPaneRedirects } from './domain-pane-redirects';
import * as paths from './paths';

/**
 * Registers a multi-page route.
 * @param {Object} options - The options object.
 * @param {Array} options.paths - The paths to register.
 * @param {Array} options.handlers - The handlers to register. These will be applied to each path.
 */
function registerMultiPage( { paths: givenPaths, handlers } ) {
	givenPaths.forEach( ( path ) => page( path, ...handlers ) );
}

function registerStandardDomainManagementPages( pathFunction, controller, handlers = [] ) {
	registerMultiPage( {
		paths: [
			pathFunction( ':site', ':domain' ),
			pathFunction( ':site', ':domain', paths.domainManagementRoot() ),
		],
		handlers: [ ...handlers, ...getCommonHandlers(), controller, makeLayout, clientRender ],
	} );
}

/**
 * Sends both forms of a classic domain management URL to the matching Dashboard page.
 */
function registerDashboardRedirect( pathFunction, getDashboardPath ) {
	registerMultiPage( {
		paths: [
			pathFunction( ':site', ':domain' ),
			pathFunction( ':site', ':domain', paths.domainManagementRoot() ),
		],
		handlers: [ redirectToMultiSiteDashboard( getDashboardPath, 'domain-page' ) ],
	} );
}

function getCommonHandlers( {
	noSitePath = paths.domainManagementRoot(),
	noSiteSelection = false,
	warnIfJetpack = true,
} = {} ) {
	const handlers = [
		...( noSiteSelection ? [] : [ siteSelection ] ),
		navigation,
		wpForTeamsGeneralNotSupportedRedirect,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
	];

	if ( noSitePath ) {
		handlers.push( domainsController.redirectIfNoSite( noSitePath ) );
	}

	if ( warnIfJetpack ) {
		handlers.push( domainsController.jetpackNoDomainsWarning );
	}

	return handlers;
}

export default function () {
	page( '/domains*', recordSiftScienceUser );

	// These redirects are work-around in response to an issue where navigating back after a
	// successful site address change shows a continuous placeholder state... #23929 for details.
	page.redirect( '/domains/manage/edit', paths.domainManagementRoot() );
	page.redirect( '/domains/manage/edit/:site', paths.domainManagementRoot() );
	// This redirect should remain until we implement the `/domains/manage/all/edit-contact-info` route
	page.redirect(
		paths.domainManagementAllEditContactInfo(),
		paths.domainManagementRoot() + '?site=all&action=edit-contact-email'
	);

	// `/domains/add/use-your-domain/:site` is deprecated and not in use.
	// See https://github.com/Automattic/wp-calypso/issues/102066
	page( '/domains/add/use-your-domain/:site', ( ctx ) => {
		const query = new URLSearchParams( ctx.querystring );
		// The domain used to be passed via the `initialQuery` URL search param
		const domain = query.get( 'initialQuery' );

		page.redirect( paths.domainUseMyDomain( ctx.params.site, { domain } ) );
	} );

	registerMultiPage( {
		paths: [
			paths.domainManagementEmail(),
			paths.domainManagementEmail( ':site', ':domain' ),
			paths.domainManagementEmail( ':site' ),
		],
		handlers: [
			stagingSiteNotSupportedRedirect,
			a4aDevSiteNotSupportedRedirect,
			domainManagementController.domainManagementEmailRedirect,
		],
	} );

	registerStandardDomainManagementPages(
		paths.domainManagementSecurity,
		domainManagementController.domainManagementSecurity
	);

	registerStandardDomainManagementPages(
		paths.domainManagementRedirectSettings,
		domainManagementController.domainManagementRedirectSettings
	);

	registerDashboardRedirect(
		paths.domainManagementEditContactInfo,
		( params ) => `/domains/${ params.domain }/contact-info`
	);

	registerStandardDomainManagementPages(
		paths.domainManagementManageConsent,
		domainManagementController.domainManagementManageConsent
	);

	registerStandardDomainManagementPages(
		paths.domainManagementDomainConnectMapping,
		domainManagementController.domainManagementDomainConnectMapping
	);

	registerDashboardRedirect(
		paths.domainManagementDns,
		( params ) => `/domains/${ params.domain }/dns`
	);

	registerDashboardRedirect(
		paths.domainManagementDnsAddRecord,
		( params ) => `/domains/${ params.domain }/dns/add`
	);

	registerStandardDomainManagementPages(
		paths.domainManagementDnsEditRecord,
		domainManagementController.domainManagementDnsEditRecord
	);

	registerDashboardRedirect(
		paths.domainManagementTransfer,
		( params ) => `/domains/${ params.domain }/transfer`
	);

	registerStandardDomainManagementPages(
		paths.domainManagementTransferOut,
		domainManagementController.domainManagementTransferOut
	);

	registerDashboardRedirect(
		paths.domainManagementTransferToAnotherUser,
		( params ) => `/domains/${ params.domain }/transfer/other-user`
	);

	registerStandardDomainManagementPages(
		paths.domainManagementTransferToAnyUser,
		domainManagementController.domainManagementTransferToAnyUser
	);

	registerDashboardRedirect(
		paths.domainManagementTransferToOtherSite,
		( params ) => `/domains/${ params.domain }/transfer/other-site`
	);

	// /domains/manage/select-site
	// Allows the user to select a site to manage domains for.
	// Workaround for not listing wordpress.com subdomains on the global /domains/manage.
	// This is **not** a workaround for /domains/manage omitting to render a site selector.
	// This and the below route will need to be removed if we ever add wordpress.com subdomains
	// to the global domain management pages and remove site specific domain management.
	// See https://github.com/Automattic/wp-calypso/issues/100339 for more details.
	page( paths.domainManagementSelectSite(), siteSelection, sites, makeLayout, clientRender );

	// /domains/manage/select-site/:site
	// Redirects to the selected site to /domains/manage/:site
	page( paths.domainManagementSelectSite( ':site' ), siteSelection, ( context ) => {
		const state = context.store.getState();
		const slug = getSelectedSiteSlug( state );
		if ( slug ) {
			return page.redirect( paths.domainManagementList( slug ) );
		}
		return page.redirect( paths.domainManagementRoot() );
	} );

	page( paths.domainManagementRoot(), redirectToMultiSiteDashboard( '/domains', 'domain-list' ) );

	page(
		paths.domainManagementList( ':site' ),
		redirectToMultiSiteDashboard( ( params ) => `/sites/${ params.site }/domains`, 'domain-list' )
	);

	page(
		paths.domainManagementAllEditSelectedContactInfo(),
		noSite,
		...getCommonHandlers( { noSitePath: false, noSiteSelection: true } ),
		domainManagementController.domainManagementAllEditSelectedContactInfo,
		makeLayout,
		clientRender
	);
	page(
		paths.domainManagementEditSelectedContactInfo( ':site' ),
		noSite,
		...getCommonHandlers( { noSitePath: false, noSiteSelection: true } ),
		domainManagementController.domainManagementEditSelectedContactInfo,
		makeLayout,
		clientRender
	);

	registerDashboardRedirect( paths.domainManagementEdit, ( { domain, site } ) => {
		if ( site && domain.endsWith( '.wordpress.com' ) ) {
			return `/sites/${ site }/domains?action=change-site-address`;
		}

		return `/domains/${ domain }`;
	} );

	registerStandardDomainManagementPages(
		paths.domainManagementSiteRedirect,
		domainManagementController.domainManagementSiteRedirect
	);

	registerDashboardRedirect(
		paths.domainManagementTransferIn,
		( params ) => `/domains/${ params.domain }/domain-transfer-setup`
	);

	page(
		'/domains/add',
		siteSelection,
		domainsController.domainsAddHeader,
		domainsController.redirectToUseYourDomainIfVipSite(),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		sites,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/mapping',
		siteSelection,
		domainsController.domainsAddHeader,
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		sites,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/transfer',
		siteSelection,
		domainsController.domainsAddHeader,
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		sites,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/site-redirect',
		siteSelection,
		domainsController.domainsAddRedirectHeader,
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		sites,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/:domain',
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add' ),
		domainsController.redirectToUseYourDomainIfVipSite(),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.domainSearch,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/:domain/email/:siteSlug',
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add' ),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.emailUpsellForDomainRegistration,
		makeLayout,
		clientRender
	);

	page(
		'/domains/add/suggestion/:suggestion/:domain',
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add' ),
		domainsController.redirectToUseYourDomainIfVipSite(),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.redirectToDomainSearchSuggestion
	);

	page(
		'/domains/add/mapping/:domain',
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add/mapping' ),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.mapDomain,
		makeLayout,
		clientRender
	);

	page(
		paths.domainMappingSetup( ':site', ':domain' ),
		redirectToMultiSiteDashboard(
			( params ) => `/domains/${ params.domain }/domain-connection-setup`,
			'domain-page'
		)
	);

	page(
		'/domains/add/site-redirect/:domain',
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add/site-redirect' ),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.siteRedirect,
		makeLayout,
		clientRender
	);

	page(
		paths.domainTransferIn( ':domain' ),
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/add/transfer' ),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.transferDomain,
		makeLayout,
		clientRender
	);

	page( paths.domainUseMyDomain( ':site' ), domainsController.redirectUseMyDomainToStepper );

	page(
		paths.domainManagementTransferInPrecheck( ':site', ':domain' ),
		siteSelection,
		navigation,
		domainsController.redirectIfNoSite( '/domains/manage' ),
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainsController.transferDomainPrecheck,
		makeLayout,
		clientRender
	);

	page(
		paths.domainManagementRoot() + '/:domain/edit',
		redirectToMultiSiteDashboard(
			( params ) => `/domains/${ params.domain }?back_to=site-domains`,
			'domain-page'
		)
	);

	page(
		'/domains/:site',
		siteSelection,
		navigation,
		domainsController.jetpackNoDomainsWarning,
		stagingSiteNotSupportedRedirect,
		a4aDevSiteNotSupportedRedirect,
		domainManagementController.domainManagementIndex,
		makeLayout,
		clientRender
	);

	registerDomainPaneRedirects( {
		domainRoot: paths.domainManagementOverviewRoot(),
		emailRoot: paths.domainManagementAllEmailRoot(),
		contactInfoRoot: paths.domainManagementAllRoot() + '/contact-info/edit',
	} );
}
