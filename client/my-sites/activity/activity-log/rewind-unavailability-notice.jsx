import { localize } from 'i18n-calypso';
import { connect } from 'react-redux';
import Banner from 'calypso/components/banner';
import getRewindState from 'calypso/state/selectors/get-rewind-state';
import { getSiteAdminUrl } from 'calypso/state/sites/selectors';

export const RewindUnavailabilityNotice = ( { adminUrl, reason, rewindState, translate } ) => {
	if ( rewindState !== 'unavailable' ) {
		return null;
	}

	switch ( reason ) {
		case 'no_connected_jetpack':
			return (
				<Banner
					icon="history"
					href={ adminUrl }
					title={ translate( 'The site is not connected.' ) }
					description={ translate(
						"We can't back up or restore your site until it has been reconnected."
					) }
				/>
			);

		default:
			return null;
	}
};

const mapStateToProps = ( state, { siteId } ) => {
	const { reason, state: rewindState } = getRewindState( state, siteId );

	return {
		adminUrl: getSiteAdminUrl( state, siteId ),
		reason,
		rewindState,
	};
};

export default connect( mapStateToProps )( localize( RewindUnavailabilityNotice ) );
