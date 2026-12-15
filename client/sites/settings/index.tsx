import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { redirectToDashboardSiteSettings } from 'calypso/sites/controller';

export default function () {
	page( '/sites/settings/site/:site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/site/:site/reset-site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/site/:site/delete-site', redirectToDashboardSiteSettings() );
	page(
		'/sites/settings/site/:site/transfer-site',
		redirectToDashboardSiteSettings( 'transfer-site' )
	);
	page( '/sites/settings/server/:site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/sftp-ssh/:site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/database/:site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/performance/:site', redirectToDashboardSiteSettings() );
	page( '/sites/settings/v2/:site/:feature?', redirectToDashboardSiteSettings() );

	page( '/sites/settings/:section', siteSelection, sites, makeLayout, clientRender );
}
