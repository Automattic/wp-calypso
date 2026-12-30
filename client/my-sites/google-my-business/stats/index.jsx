import { Button, Gridicon } from '@automattic/components';
import { CALYPSO_CONTACT } from '@automattic/urls';
import { localize } from 'i18n-calypso';
import { Component } from 'react';
import { connect } from 'react-redux';
import StatsNavigation from 'calypso/blocks/stats-navigation';
import DocumentHead from 'calypso/components/data/document-head';
import QueryKeyringConnections from 'calypso/components/data/query-keyring-connections';
import QueryKeyringServices from 'calypso/components/data/query-keyring-services';
import QuerySiteKeyrings from 'calypso/components/data/query-site-keyrings';
import Notice from 'calypso/components/notice';
import NoticeAction from 'calypso/components/notice/notice-action';
import PageViewTracker from 'calypso/lib/analytics/page-view-tracker';
import GoogleMyBusinessLocation from 'calypso/my-sites/google-my-business/location';
import PageHeader from 'calypso/my-sites/stats/components/headers/page-header';
import Main from 'calypso/my-sites/stats/components/stats-main';
import { enhanceWithSiteType, recordTracksEvent } from 'calypso/state/analytics/actions';
import getGoogleMyBusinessConnectedLocation from 'calypso/state/selectors/get-google-my-business-connected-location';
import { getSelectedSiteSlug, getSelectedSiteId } from 'calypso/state/ui/selectors';
import { withEnhancers } from 'calypso/state/utils';

import './style.scss';

class GoogleMyBusinessStats extends Component {
	trackUpdateListingClick = () => {
		this.props.recordTracksEvent( 'calypso_google_my_business_stats_update_listing_button_click' );
	};

	render() {
		const { isLocationVerified, locationData, siteId, siteSlug, translate } = this.props;

		return (
			<Main fullWidthLayout>
				<PageViewTracker
					path="/google-my-business/stats/:site"
					title="Google Business Profile > Stats"
				/>

				<DocumentHead title={ translate( 'Jetpack Stats' ) } />

				<QuerySiteKeyrings siteId={ siteId } />
				<QueryKeyringConnections forceRefresh />
				<QueryKeyringServices />

				<div className="stats">
					<PageHeader
						titleProps={ {
							subtitle: translate( 'Simple, powerful analytics to grow your site.' ),
						} }
					/>
					<StatsNavigation selectedItem="googleMyBusiness" siteId={ siteId } slug={ siteSlug } />

					{ ! locationData && (
						<Notice
							status="is-error"
							showDismiss={ false }
							text={ translate( 'There is an error with your Google Business Profile account.' ) }
						>
							<NoticeAction href={ CALYPSO_CONTACT }>
								{ translate( 'Contact Support' ) }
							</NoticeAction>
						</Notice>
					) }

					{ !! locationData && ! isLocationVerified && (
						<Notice
							status="is-error"
							text={ translate(
								'Your location has not been verified. ' +
									'Statistics are not available until you have {{a}}verified your location{{/a}} with Google.',
								{
									components: {
										a: (
											<a
												href="https://support.google.com/business/answer/7107242"
												target="_blank"
												rel="noopener noreferrer"
											/>
										),
									},
								}
							) }
						/>
					) }

					<div className="stats__gmb-location-wrapper">
						<GoogleMyBusinessLocation location={ locationData }>
							<Button
								href="https://business.google.com/"
								onClick={ this.trackUpdateListingClick }
								target="_blank"
							>
								{ translate( 'Update Listing' ) } <Gridicon icon="external" />
							</Button>
						</GoogleMyBusinessLocation>
					</div>
				</div>
			</Main>
		);
	}
}

export default connect(
	( state ) => {
		const siteId = getSelectedSiteId( state );
		const locationData = getGoogleMyBusinessConnectedLocation( state, siteId );
		const isLocationVerified = locationData?.meta?.state?.isVerified ?? false;

		return {
			isLocationVerified,
			locationData,
			siteId,
			siteSlug: getSelectedSiteSlug( state ),
		};
	},
	{
		recordTracksEvent: withEnhancers( recordTracksEvent, enhanceWithSiteType ),
	}
)( localize( GoogleMyBusinessStats ) );
