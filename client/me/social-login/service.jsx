import { CompactCard } from '@automattic/components';
import { connect } from 'react-redux';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import SocialLoginActionButton from './action-button';

const SocialLoginService = ( {
	service,
	icon,
	label,
	isConnected,
	redirectUri,
	socialConnectionEmail,
	socialServiceResponse,
	connectedLink,
} ) => (
	<CompactCard>
		<div className="social-login__header">
			<div className="social-login__header-info">
				<div className="social-login__header-icon">{ icon }</div>
				<h3>{ label ? label : service }</h3>
				{ socialConnectionEmail && <p>{ ' - ' + socialConnectionEmail }</p> }
			</div>

			<div className="social-login__header-action">
				<SocialLoginActionButton
					redirectUri={ redirectUri }
					service={ service }
					isConnected={ isConnected }
					socialServiceResponse={ socialServiceResponse }
				/>
			</div>
		</div>

		{ isConnected && connectedLink && (
			<p className="social-login__connected-link">{ connectedLink }</p>
		) }
	</CompactCard>
);

const isConnectionForService = ( service ) => ( connection ) => connection.service === service;

export default connect( ( state, { service } ) => {
	const currentUser = getCurrentUser( state );
	const connections = currentUser.social_login_connections || [];
	const socialLoginConnection = connections.find( isConnectionForService( service ) );
	return {
		isConnected: !! socialLoginConnection,
		socialConnectionEmail: socialLoginConnection?.service_user_email ?? '',
	};
} )( SocialLoginService );
