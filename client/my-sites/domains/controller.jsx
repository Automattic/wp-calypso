import page from '@automattic/calypso-router';
import { addQueryArgs } from '@wordpress/url';
import { translate } from 'i18n-calypso';
import DocumentHead from 'calypso/components/data/document-head';
import TransferDomainStep from 'calypso/components/domains/transfer-domain-step';
import EmptyContent from 'calypso/components/empty-content';
import Main from 'calypso/components/main';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { bumpStat } from 'calypso/lib/analytics/mc';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import { sectionify } from 'calypso/lib/route';
import CalypsoShoppingCartProvider from 'calypso/my-sites/checkout/calypso-shopping-cart-provider';
import MapDomain from 'calypso/my-sites/domains/map-domain';
import {
	domainManagementTransferIn,
	domainManagementTransferInPrecheck,
	domainMapping,
	domainTransferIn,
	domainUseMyDomain,
} from 'calypso/my-sites/domains/paths';
import TransferDomain from 'calypso/my-sites/domains/transfer-domain';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import getSites from 'calypso/state/selectors/get-sites';
import isSiteAutomatedTransfer from 'calypso/state/selectors/is-site-automated-transfer';
import { isJetpackSite, isWpcomFlexSite } from 'calypso/state/sites/selectors';
import {
	getSelectedSiteId,
	getSelectedSite,
	getSelectedSiteSlug,
} from 'calypso/state/ui/selectors';
import DomainSearch from './domain-search';
import SiteRedirect from './domain-search/site-redirect';
import EmailProvidersUpsell from './email-providers-upsell';

const noop = () => {};
const domainsAddHeader = ( context, next ) => {
	context.getSiteSelectionHeaderText = () => {
		return translate( 'Select a site to add a domain' );
	};

	next();
};

const domainsAddRedirectHeader = ( context, next ) => {
	context.getSiteSelectionHeaderText = () => {
		return translate( 'Select a site to add Site Redirect' );
	};

	next();
};

const redirectToDomainSearchSuggestion = ( context ) => {
	return page.redirect(
		`/domains/add/${ context.params.domain }?suggestion=${ context.params.suggestion }`
	);
};

const domainSearch = ( context, next ) => {
	// Scroll to the top
	if ( typeof window !== 'undefined' ) {
		window.scrollTo( 0, 0 );
	}

	context.primary = (
		<Main wideLayout>
			<PageViewTracker path="/domains/add/:site" title="Domain Search > Domain Registration" />
			<DocumentHead title={ translate( 'Domain Search' ) } />
			<CalypsoShoppingCartProvider>
				<DomainSearch />
			</CalypsoShoppingCartProvider>
		</Main>
	);
	next();
};

const siteRedirect = ( context, next ) => {
	const backUrl = context.query?.redirect_to;
	context.primary = (
		<Main>
			<PageViewTracker
				path="/domains/add/site-redirect/:site"
				title="Domain Search > Site Redirect"
			/>
			<DocumentHead title={ translate( 'Redirect a Site' ) } />
			<CalypsoShoppingCartProvider>
				<SiteRedirect backUrl={ backUrl } />
			</CalypsoShoppingCartProvider>
		</Main>
	);
	next();
};

const mapDomain = ( context, next ) => {
	const backUrl = context.query?.redirect_to;
	context.primary = (
		<Main wideLayout>
			<PageViewTracker path={ domainMapping( ':site' ) } title="Domain Search > Domain Mapping" />
			<DocumentHead title={ translate( 'Map a Domain' ) } />
			<CalypsoShoppingCartProvider>
				<MapDomain backUrl={ backUrl } initialQuery={ context.query.initialQuery } />
			</CalypsoShoppingCartProvider>
		</Main>
	);
	next();
};

const transferDomain = ( context, next ) => {
	const useStandardBack =
		context.query.useStandardBack === 'true' || context.query.useStandardBack === '1';

	context.primary = (
		<Main wideLayout>
			<PageViewTracker
				path={ domainTransferIn( ':site' ) }
				title="Domain Search > Domain Transfer"
			/>
			<DocumentHead title={ translate( 'Transfer a Domain' ) } />
			<CalypsoShoppingCartProvider>
				<TransferDomain
					basePath={ sectionify( context.path ) }
					initialQuery={ context.query.initialQuery }
					useStandardBack={ useStandardBack }
				/>
			</CalypsoShoppingCartProvider>
		</Main>
	);
	next();
};

const transferDomainPrecheck = ( context, next ) => {
	const state = context.store.getState();
	const siteSlug = getSelectedSiteSlug( state ) || '';
	const domain = context?.params?.domain ?? '';

	const handleGoBack = () => {
		if ( context.query.goBack === 'use-my-domain' ) {
			page( domainUseMyDomain( siteSlug, { domain } ) );
			return;
		}
		page( domainManagementTransferIn( siteSlug, domain ) );
	};
	context.primary = (
		<Main>
			<PageViewTracker
				path={ domainManagementTransferInPrecheck( ':site', ':domain' ) }
				title="My Sites > Domains > Selected Domain"
			/>
			<CalypsoShoppingCartProvider>
				<div>
					<TransferDomainStep forcePrecheck initialQuery={ domain } goBack={ handleGoBack } />
				</div>
			</CalypsoShoppingCartProvider>
		</Main>
	);
	next();
};

const emailUpsellForDomainRegistration = ( context, next ) => {
	context.primary = (
		<Main wideLayout>
			<PageViewTracker
				path="/domains/add/:domain/email/:site"
				title="Domain Search > Domain Registration > Email"
			/>
			<DocumentHead
				title={ translate( 'Register %(domain)s', {
					args: { domain: context.params.domain },
				} ) }
			/>
			<EmailProvidersUpsell
				selectedDomainName={ context.params.domain }
				selectedEmailProviderSlug={ context.query.provider }
				selectedIntervalLength={ context.query.interval }
			/>
		</Main>
	);

	next();
};

const redirectIfNoSite = ( redirectTo ) => {
	return ( context, next ) => {
		const state = context.store.getState();
		const siteId = getSelectedSiteId( state );
		const sites = getSites( state );
		const siteIds = sites.map( ( site ) => site?.ID );

		if ( ! siteIds.includes( siteId ) ) {
			const user = getCurrentUser( state );
			const visibleSiteCount = user?.visible_site_count ?? 0;
			//if only one site navigate to stats to avoid redirect loop
			const redirect = visibleSiteCount > 1 ? redirectTo : '/stats';
			return page.redirect( redirect );
		}
		next();
	};
};

const redirectToUseYourDomainIfVipSite = () => {
	return ( context, next ) => {
		const state = context.store.getState();
		const selectedSite = getSelectedSite( state );

		if ( selectedSite && selectedSite.is_vip ) {
			return page.redirect(
				domainUseMyDomain( selectedSite.slug, {
					domain: context?.params?.suggestion ?? '',
				} )
			);
		}

		next();
	};
};

const jetpackNoDomainsWarning = ( context, next ) => {
	const state = context.store.getState();
	const siteId = getSelectedSiteId( state );
	const isJetpack = isJetpackSite( state, siteId ) && ! isSiteAutomatedTransfer( state, siteId );
	const isFlexSite = isWpcomFlexSite( state, siteId );

	if ( siteId && isJetpack && ! isFlexSite ) {
		context.primary = (
			<Main>
				<PageViewTracker
					path={ context.path.startsWith( '/domains/add' ) ? '/domains/add' : '/domains/manage' }
					title="My Sites > Domains > No Domains On Jetpack"
				/>
				<EmptyContent
					title={ translate( 'Domains are not available for this site.' ) }
					line={ translate(
						'You can only purchase domains for sites hosted on WordPress.com at this time.'
					) }
					action={ translate( 'View Plans' ) }
					actionURL={ '/plans/' + getSelectedSiteSlug( state ) }
				/>
			</Main>
		);

		makeLayout( context, noop );
		clientRender( context );
	} else {
		next();
	}
};

// `/domains/add/use-my-domain/:site` now sends the user to the stepper flow that the
// Dashboard's own "Use a domain name I own" button links to.
const redirectUseMyDomainToStepper = ( context ) => {
	bumpStat( 'dashboard-redirect', 'use-my-domain-flow' );
	window.location.replace(
		addQueryArgs( '/setup/domain/use-my-domain', {
			siteSlug: context.params.site,
			domainConnectionSetupUrl: dashboardLink( '/domains/%s/domain-connection-setup' ),
			dashboard: 'dotcom',
		} )
	);
};

export default {
	domainsAddHeader,
	domainsAddRedirectHeader,
	domainSearch,
	emailUpsellForDomainRegistration,
	jetpackNoDomainsWarning,
	siteRedirect,
	mapDomain,
	redirectToDomainSearchSuggestion,
	redirectIfNoSite,
	redirectToUseYourDomainIfVipSite,
	transferDomain,
	transferDomainPrecheck,
	redirectUseMyDomainToStepper,
};
