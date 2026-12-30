import { userSettingsQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { __ } from '@wordpress/i18n';
import { bell, comment, commentAuthorAvatar, lock, payment, settings } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAppContext } from '../../../app/context';
import { SidebarBackButton, SidebarMenu, SidebarMenuItem } from '../../../components/sidebar-menu';
import { Text } from '../../../components/text';

import './style.scss';

export default function MeSidebar() {
	const { data: userSettings } = useQuery( userSettingsQuery() );

	if ( ! userSettings ) {
		return null;
	}

	return (
		<Stack direction="column" gap="sm">
			<SidebarBackButton to="/sites">{ __( 'Back to Sites' ) }</SidebarBackButton>
			<Stack direction="column" gap="lg">
				<Stack gap="md" align="center" justify="flex-start">
					<div className="me-sidebar__avatar-wrapper">
						<div className="me-sidebar__avatar">
							<img src={ userSettings.avatar_URL } alt={ __( 'Profile photo' ) } />
						</div>
					</div>
					<Stack
						direction="column"
						// eslint-disable-next-line @wordpress/no-ds-tokens -- TODO: Move to the stylesheet.
						style={ { minWidth: 0, color: 'var( --wpds-color-foreground-content-neutral )' } }
					>
						<Text variant="heading-md" truncate>
							{ userSettings.display_name }
						</Text>
						<Text variant="body-sm" tone="muted" truncate>
							{ `@${ userSettings.user_login }` }
						</Text>
					</Stack>
				</Stack>
				<MeMenuSidebar />
			</Stack>
		</Stack>
	);
}

function MeMenuSidebar() {
	const { supports } = useAppContext();

	return (
		<SidebarMenu>
			<SidebarMenuItem icon={ commentAuthorAvatar } to="/me/account">
				{ __( 'Account' ) }
			</SidebarMenuItem>
			<SidebarMenuItem icon={ settings } to="/me/preferences">
				{ __( 'Preferences' ) }
			</SidebarMenuItem>
			<SidebarMenuItem icon={ payment } to="/me/billing">
				{ __( 'Billing' ) }
			</SidebarMenuItem>
			<SidebarMenuItem icon={ lock } to="/me/security">
				{ __( 'Security' ) }
			</SidebarMenuItem>
			{ supports.notifications && (
				<SidebarMenuItem icon={ bell } to="/me/notifications">
					{ __( 'Notifications' ) }
				</SidebarMenuItem>
			) }
			<SidebarMenuItem icon={ comment } to="/me/agent">
				{ __( 'WordPress Agent' ) }
			</SidebarMenuItem>
		</SidebarMenu>
	);
}
