import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender } from 'calypso/controller';
import { siteSelection, sites } from 'calypso/my-sites/controller';
import { redirectToDashboardSitePage } from 'calypso/sites/controller';

export default function () {
	page( '/github-deployments', siteSelection, sites, makeLayout, clientRender );

	const redirectToDeployments = redirectToDashboardSitePage(
		'github-deployments',
		( { site } ) => `/sites/${ site }/deployments`
	);
	page( '/github-deployments/:site', redirectToDeployments );
	page( '/github-deployments/:site/logs/:deploymentId', redirectToDeployments );
	page(
		'/github-deployments/:site/create',
		redirectToDashboardSitePage(
			'github-deployments',
			( { site } ) => `/sites/${ site }/settings/repositories`
		)
	);
	page(
		'/github-deployments/:site/manage/:deploymentId',
		redirectToDashboardSitePage(
			'github-deployments',
			( { site, deploymentId } ) =>
				`/sites/${ site }/settings/repositories/manage/${ deploymentId }`
		)
	);
}
