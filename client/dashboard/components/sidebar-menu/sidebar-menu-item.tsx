import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../app/analytics';
import RouterLinkButton from '../router-link-button';
import type { ActiveOptions } from '@tanstack/react-router';

import './sidebar-menu-item.scss';

interface SidebarMenuItemProps {
	to?: string;
	href?: string;
	icon?: React.JSX.Element;
	suffix?: React.ReactNode;
	children: React.ReactNode;
	activeOptions?: ActiveOptions;
	search?: Record< string, string >;
	onClick?: ( event: React.MouseEvent ) => void;
}

export function SidebarMenuItem( {
	to,
	href,
	icon,
	suffix,
	children,
	activeOptions,
	search,
	onClick,
}: SidebarMenuItemProps ) {
	const { recordTracksEvent } = useAnalytics();

	const handleClick = ( event: React.MouseEvent ) => {
		recordTracksEvent( 'calypso_dashboard_menu_item_click', { to: to ?? href ?? '' } );
		onClick?.( event );
	};

	const label = href ? (
		<Stack gap="xs" align="center" justify="flex-start">
			<span>{ children }</span>
			<span aria-label={ __( '(opens in a new tab)' ) }>&#8599;</span>
		</Stack>
	) : (
		<span>{ children }</span>
	);

	const content =
		icon || suffix ? (
			<Stack
				className="dashboard-sidebar__menu-item-content"
				gap="sm"
				align="center"
				justify="flex-start"
			>
				{ icon && <Icon icon={ icon } size={ 20 } /> }
				{ label }
				{ suffix && <span className="dashboard-sidebar__menu-item-suffix">{ suffix }</span> }
			</Stack>
		) : (
			label
		);

	if ( href ) {
		return (
			<Button
				className="dashboard-sidebar__menu-item"
				variant="tertiary"
				href={ href }
				target="_blank"
				rel="noopener noreferrer"
				__next40pxDefaultSize
				onClick={ handleClick }
			>
				{ content }
			</Button>
		);
	}

	return (
		<RouterLinkButton
			className="dashboard-sidebar__menu-item"
			variant="tertiary"
			to={ to as string }
			activeOptions={ activeOptions }
			search={ search }
			__next40pxDefaultSize
			onClick={ handleClick }
		>
			{ content }
		</RouterLinkButton>
	);
}
