import { Button } from '@automattic/components';
import { localize } from 'i18n-calypso';

const SharingServiceConnectedAccounts = ( {
	children,
	connect = () => {},
	service,
	translate,
} ) => {
	const allowMultipleAccounts = [ 'instagram-basic-display', 'p2_github' ];
	const doesNotAllowMultipleAccounts = [ 'google_plus', 'mastodon', 'bluesky' ];
	const shouldShowConnectButton =
		( 'publicize' === service.type || allowMultipleAccounts.includes( service.ID ) ) &&
		! doesNotAllowMultipleAccounts.includes( service.ID );

	return (
		<div className="connections__sharing-service-accounts-detail">
			<ul className="connections__sharing-service-connected-accounts">{ children }</ul>
			{ shouldShowConnectButton && (
				<Button onClick={ connect }>
					{ translate( 'Connect one more account', {
						comment: 'Sharing: Publicize connections',
					} ) }
				</Button>
			) }
		</div>
	);
};

export default localize( SharingServiceConnectedAccounts );
