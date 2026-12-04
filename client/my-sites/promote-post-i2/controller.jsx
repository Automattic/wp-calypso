import page from '@automattic/calypso-router';
import BlazePressWidget from 'calypso/components/blazepress-widget';
import CampaignItemPage from 'calypso/my-sites/promote-post-i2/components/campaign-item-page';
import PromotedPostsRedesignI2, { TAB_OPTIONS } from 'calypso/my-sites/promote-post-i2/main';
import getCurrentQueryArguments from 'calypso/state/selectors/get-current-query-arguments';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { getAdvertisingDashboardPath, getWidgetParams } from './utils';

// Compatibility: Checks that the order of the tab and site are correct, redirects the user if they are switched
export const checkValidTabInNavigation = ( context, next ) => {
	const { site, tab } = context.params;
	if ( site && tab && ! TAB_OPTIONS.includes( tab ) && TAB_OPTIONS.includes( site ) ) {
		return page.redirect( getAdvertisingDashboardPath( `/${ site }/${ tab }` ) );
	}

	next();
};

// IDs go into API request paths, so anything but digits could point the request elsewhere.
const isNumericId = ( id ) => /^\d+$/.test( id );

export const promotedPosts = ( context, next ) => {
	const { tab, receiptId = undefined } = context.params;
	// Force 'payments' tab when viewing a receipt
	const effectiveTab = receiptId ? 'payments' : tab;
	context.primary = (
		<PromotedPostsRedesignI2
			tab={ effectiveTab }
			receiptId={ isNumericId( receiptId ) ? receiptId : undefined }
		/>
	);
	next();
};

export const campaignDetails = ( context, next ) => {
	const { campaignId } = context.params;
	context.primary = isNumericId( campaignId ) ? (
		<CampaignItemPage campaignId={ campaignId } />
	) : (
		<PromotedPostsRedesignI2 tab="campaigns" />
	);
	next();
};

export const promoteWidget = ( context, next ) => {
	const { item } = context.params;

	const state = context.store.getState();
	const siteId = getSelectedSiteId( state );

	const widgetParams = getWidgetParams( item );
	const postId = isNumericId( widgetParams.selectedPostId ) ? widgetParams.selectedPostId : '';
	const campaignId = isNumericId( widgetParams.selectedCampaignId )
		? widgetParams.selectedCampaignId
		: '';

	const currentQuery = getCurrentQueryArguments( state );
	const source = currentQuery?.source?.toString();

	context.primary = (
		<BlazePressWidget
			isVisible
			siteId={ siteId }
			postId={ postId }
			campaignId={ campaignId }
			keyValue={ item }
			source={ source }
		/>
	);

	next();
};
