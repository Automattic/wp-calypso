import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { redirectToDashboardSitePage } from 'calypso/sites/controller';

export default function () {
	page( '/site-monitoring', siteSelection, sites, makeLayout, clientRender );

	page(
		'/site-monitoring/:site',
		redirectToDashboardSitePage( 'site-monitoring', ( { site } ) => `/sites/${ site }/monitoring` )
	);
}
