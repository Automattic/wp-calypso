import { useRouterState } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
import { Icon, chevronDown, chevronUp } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import clsx from 'clsx';
import { useId, useState, useEffect } from 'react';
import { useAnalytics } from '../../app/analytics';

import './sidebar-expandable-menu-item.scss';

interface SidebarExpandableMenuItemProps {
	label: string;
	icon?: React.JSX.Element;
	to: string;
	/** Other paths that mark the item active, for groups whose screens share no prefix. */
	activePaths?: string[];
	children: React.ReactNode;
}

export function SidebarExpandableMenuItem( {
	label,
	icon,
	to,
	activePaths = [],
	children,
}: SidebarExpandableMenuItemProps ) {
	const { recordTracksEvent } = useAnalytics();
	const pathname = useRouterState( {
		select: ( state ) => state.location.pathname,
	} );
	const isActive = [ to, ...activePaths ].some( ( path ) => pathname.startsWith( path ) );
	const [ isOpen, setIsOpen ] = useState( isActive );
	const panelId = useId();

	// Sync open state with active state when navigating
	useEffect( () => {
		setIsOpen( isActive );
	}, [ isActive ] );

	return (
		<Stack
			direction="column"
			gap={ isOpen ? 'xs' : undefined }
			className="dashboard-sidebar__expandable"
		>
			<Button
				className="dashboard-sidebar__menu-item"
				variant="tertiary"
				onClick={ () => {
					const nextOpen = ! isOpen;
					setIsOpen( nextOpen );
					recordTracksEvent( 'calypso_dashboard_menu_item_toggled', {
						item: to,
						expanded: nextOpen,
					} );
				} }
				aria-expanded={ isOpen }
				aria-controls={ panelId }
				__next40pxDefaultSize
			>
				<Stack gap="sm" align="center" justify="space-between" style={ { width: '100%' } }>
					<Stack gap="sm" align="center" justify="flex-start">
						{ icon && <Icon icon={ icon } size={ 20 } /> }
						<span>{ label }</span>
					</Stack>
					<Icon icon={ isOpen ? chevronUp : chevronDown } size={ 18 } />
				</Stack>
			</Button>
			{ /* Wrapper div is needed because Stack's flex layout interferes with the CSS height animation. */ }
			<div
				className={ clsx( 'dashboard-sidebar__expandable-panel', {
					'is-open': isOpen,
				} ) }
				inert={ ! isOpen }
			>
				<Stack direction="column" gap="xs" id={ panelId }>
					{ children }
				</Stack>
			</div>
		</Stack>
	);
}
