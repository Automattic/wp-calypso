import page from '@automattic/calypso-router';
import { makeLayout, render as clientRender, notFound } from 'calypso/controller';
import { navigation, siteSelection } from 'calypso/my-sites/controller';
import { siteSettings } from 'calypso/my-sites/site-settings/settings-controller';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { jetpack } from './controller';

const notFoundIfNotEnabled = ( context, next ) => {
	const state = context.store.getState();
	const siteId = getSelectedSiteId( state );
	if ( ! siteId ) {
		return notFound( context, next );
	}

	next();
};

export default function () {
	page(
		'/settings/jetpack/:site_id',
		siteSelection,
		navigation,
		siteSettings,
		jetpack,
		notFoundIfNotEnabled,
		makeLayout,
		clientRender
	);
}
