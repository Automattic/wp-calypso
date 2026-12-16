import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { redirectToDashboardSitePage } from 'calypso/sites/controller';

export default function () {
	page( '/site-logs', siteSelection, sites, makeLayout, clientRender );

	const redirectToPhpLogs = redirectToDashboardSitePage(
		'site-logs',
		( { site } ) => `/sites/${ site }/logs/php`
	);
	page( '/site-logs/:site', redirectToPhpLogs );
	page( '/site-logs/:site/php', redirectToPhpLogs );
	page(
		'/site-logs/:site/web',
		redirectToDashboardSitePage( 'site-logs', ( { site } ) => `/sites/${ site }/logs/server` )
	);
}
