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

	// The site can be linked to an account without a location, or to another admin's account.
	// Offer to disconnect those too, because new connections are no longer supported.
	getConnectionStatus( ...args ) {
		const status = super.getConnectionStatus( ...args );
		return 'not-connected' === status ? 'must-disconnect' : status;
	}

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
		removableConnections: props.keyringConnections,
		fetchConnection: props.requestKeyringConnections,
		siteUserConnections: getSiteUserConnectionsForGoogleMyBusiness( state, props.siteId ),
	} ),
	{ disconnectAllGoogleMyBusinessAccounts }
);
