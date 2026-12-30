import GoogleMyBusinessLogo from 'calypso/my-sites/google-my-business/logo';
import { disconnectAllGoogleMyBusinessAccounts } from 'calypso/state/google-my-business/actions';
import getSiteUserConnectionsForGoogleMyBusiness from 'calypso/state/selectors/get-site-user-connections-for-google-my-business';
import { SharingService, connectFor } from '../service';

export class GoogleMyBusiness extends SharingService {
	// override `removeConnection` to remove the keyring connection instead of the publicize one
	removeConnection = () => {
		this.setState( { isDisconnecting: true } );
		this.props.disconnectAllGoogleMyBusinessAccounts( this.props.siteId ).finally( () => {
			this.setState( { isDisconnecting: false } );
		} );
	};

	// This service is only listed for linked sites, but the link can lack a location or belong to
	// another admin. Treat those as connected too, so that they can be disconnected.
	getConnectionStatus( ...args ) {
		const status = super.getConnectionStatus( ...args );
		return 'not-connected' === status ? 'connected' : status;
	}

	canRemoveConnection = () => true;

	renderLogo() {
		// Render a custom logo here because Google Business Profile is not part of SocialLogos
		return (
			<GoogleMyBusinessLogo
				// eslint-disable-next-line wpcalypso/jsx-classname-namespace
				className="sharing-service__logo"
				height="36"
				style={ { padding: 6 + 'px' } }
				width="36"
			/>
		);
	}
}

export default connectFor(
	GoogleMyBusiness,
	( state, props ) => ( {
		...props,
		fetchConnection: props.requestKeyringConnections,
		siteUserConnections: getSiteUserConnectionsForGoogleMyBusiness( state, props.siteId ),
	} ),
	{ disconnectAllGoogleMyBusinessAccounts }
);
