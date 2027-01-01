import { useNavigate } from '@tanstack/react-router';
import {
	__experimentalItem as Item,
	__experimentalItemGroup as ItemGroup,
	FlexBlock,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, plus } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../app/analytics';
import { domainsIndexRoute } from '../../../app-dotcom/routes/domains/route';

import './style.scss';

export type AddNewDomainOrigin = 'choose-domain' | 'add-forwarder' | 'emails';

type AddNewDomainProps = {
	origin?: AddNewDomainOrigin;
};

export default function AddNewDomain( { origin = 'emails' }: AddNewDomainProps ) {
	const navigate = useNavigate();
	const { recordTracksEvent } = useAnalytics();

	return (
		<ItemGroup className="add-new-domain__itemlist" isBordered isSeparated>
			<Item
				onClick={ () => {
					recordTracksEvent( 'calypso_dashboard_emails_add_new_domain_click', {
						origin,
					} );
					navigate( { to: domainsIndexRoute.fullPath } );
				} }
			>
				<Stack gap="sm" align="center" justify="flex-start" style={ { width: '100%' } }>
					<FlexBlock>{ __( 'Add a new domain' ) }</FlexBlock>
					<Icon className="add-new-domain__icon" icon={ plus } />
				</Stack>
			</Item>
		</ItemGroup>
	);
}
