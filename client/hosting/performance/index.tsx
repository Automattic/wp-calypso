import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { redirectToDashboardSitePage } from 'calypso/sites/controller';

export default function () {
	page( '/sites/performance', siteSelection, sites, makeLayout, clientRender );

	page(
		'/sites/performance/:site',
		redirectToDashboardSitePage(
			'site-performance',
			( { site } ) => `/sites/${ site }/performance`
		)
	);
}
