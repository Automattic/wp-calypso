import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { registerDomainPaneRedirects } from 'calypso/my-sites/domains/domain-pane-redirects';
import { redirectToDashboardSiteOverview } from 'calypso/sites/controller';

export default function () {
	page( '/overview', siteSelection, sites, makeLayout, clientRender );

	page( '/overview/:site', redirectToDashboardSiteOverview );

	registerDomainPaneRedirects( {
		domainRoot: '/overview/site-domain/domain',
		emailRoot: '/overview/site-domain/email',
		contactInfoRoot: '/overview/site-domain/contact-info/edit',
	} );
}
