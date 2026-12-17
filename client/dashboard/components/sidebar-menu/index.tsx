import { arrowLeft } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../app/analytics';
import RouterLinkButton from '../router-link-button';

import './style.scss';

export { SidebarExpandableMenuItem } from './sidebar-expandable-menu-item';
export { SidebarMenuItem } from './sidebar-menu-item';
export { SidebarMenuSwitcherItem } from './sidebar-menu-switcher-item';

export function SidebarMenu( { children }: { children: React.ReactNode } ) {
	return (
		<Stack direction="column" gap="xs" render={ <nav /> } className="dashboard-sidebar__menu">
			{ children }
		</Stack>
	);
}

export function SidebarBackButton( { to, children }: { to: string; children: React.ReactNode } ) {
	const { recordTracksEvent } = useAnalytics();

	const handleClick = () => {
		recordTracksEvent( 'calypso_dashboard_sidebar_back_button_click', { to } );
	};

	return (
		<SidebarMenu>
			<RouterLinkButton
				className="dashboard-sidebar__back-button"
				icon={ arrowLeft }
				iconSize={ 18 }
				to={ to }
				onClick={ handleClick }
			>
				{ children }
			</RouterLinkButton>
		</SidebarMenu>
	);
}
