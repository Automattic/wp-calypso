import { Button, __experimentalHStack as HStack } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon } from '@wordpress/icons';
import { useAnalytics } from '../../app/analytics';
import RouterLinkButton from '../router-link-button';
import type { ActiveOptions } from '@tanstack/react-router';

import './sidebar-menu-item.scss';

interface SidebarMenuItemProps {
	to?: string;
	href?: string;
	icon?: React.JSX.Element;
	children: React.ReactNode;
	activeOptions?: ActiveOptions;
	search?: Record< string, string >;
	onClick?: ( event: React.MouseEvent ) => void;
	/** A small marker after the label, such as a count or a short offer tag. */
	badge?: React.ReactNode;
}

export function SidebarMenuItem( {
	to,
	href,
	icon,
	children,
	activeOptions,
	search,
	onClick,
	badge,
}: SidebarMenuItemProps ) {
	const { recordTracksEvent } = useAnalytics();

	const handleClick = ( event: React.MouseEvent ) => {
		recordTracksEvent( 'calypso_dashboard_menu_item_click', { to: to ?? href ?? '' } );
		onClick?.( event );
	};

	const text = href ? (
		<HStack justify="flex-start" spacing={ 1 }>
			<span>{ children }</span>
			<span aria-label={ __( '(opens in a new tab)' ) }>&#8599;</span>
		</HStack>
	) : (
		<span>{ children }</span>
	);
	const label = badge ? (
		<>
			{ text }
			<span className="dashboard-sidebar__menu-item-badge">{ badge }</span>
		</>
	) : (
		text
	);

	const content = icon ? (
		<HStack justify="flex-start" spacing={ 2 }>
			<Icon icon={ icon } size={ 20 } />
			{ label }
		</HStack>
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
