import { Stack } from '@wordpress/ui';

import './sidebar-menu-switcher-item.scss';

interface SidebarMenuSwitcherItemProps {
	switcher: React.ReactNode;
	children: React.ReactNode;
}

export function SidebarMenuSwitcherItem( { switcher, children }: SidebarMenuSwitcherItemProps ) {
	return (
		<Stack align="center" justify="space-between" className="sidebar-menu-switcher-item">
			{ children }
			<div className="sidebar-menu-switcher-item__switcher">{ switcher }</div>
		</Stack>
	);
}
