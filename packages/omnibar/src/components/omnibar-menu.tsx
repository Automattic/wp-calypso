import { Button, Menu } from '@wordpress/ui';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { OmnibarNodeContent } from './omnibar-node';
import type { OmnibarNode } from '../types';

import './omnibar-menu.scss';

/**
 * Whether Tab moves between the items, as in the WP Admin bar. A menu focuses its first tabbable
 * item when it opens, so a menu that opens on hover has none, or that item would look selected.
 */
const AreItemsTabbableContext = createContext( false );

function useOnView( onView?: () => void ) {
	const hasViewed = useRef( false );

	useEffect( () => {
		if ( hasViewed.current || ! onView ) {
			return;
		}
		hasViewed.current = true;
		onView();
	}, [ onView ] );
}

function OmnibarMenuItem( { node }: { node: OmnibarNode } ) {
	useOnView( node.onView );
	const tabIndex = useContext( AreItemsTabbableContext ) ? 0 : -1;

	if ( node.children?.length ) {
		return (
			<Menu.SubmenuRoot>
				<Menu.SubmenuTrigger tabIndex={ tabIndex }>
					<Menu.ItemLabel className="omnibar__menu-item-label">
						<OmnibarNodeContent node={ node } />
					</Menu.ItemLabel>
				</Menu.SubmenuTrigger>
				<Menu.Popup className="omnibar__popover is-submenu">
					<OmnibarMenuContent nodes={ node.children } />
				</Menu.Popup>
			</Menu.SubmenuRoot>
		);
	}

	if ( node.disabled ) {
		return (
			<div className="omnibar__menu-static-item">
				<OmnibarNodeContent node={ node } />
			</div>
		);
	}

	const label = (
		<Menu.ItemLabel className="omnibar__menu-item-label">
			<OmnibarNodeContent node={ node } />
		</Menu.ItemLabel>
	);

	if ( node.href ) {
		return (
			<Menu.LinkItem
				tabIndex={ tabIndex }
				closeOnClick
				href={ node.href }
				target={ node.target }
				rel={ node.rel }
				title={ node.tooltip }
				onClick={ node.onClick }
			>
				{ label }
			</Menu.LinkItem>
		);
	}

	return (
		<Menu.Item tabIndex={ tabIndex } onClick={ node.onClick }>
			{ label }
		</Menu.Item>
	);
}

function OmnibarMenuContent( { nodes }: { nodes: OmnibarNode[] } ) {
	const ungroupedItems: OmnibarNode[] = [];
	const groups: OmnibarNode[] = [];

	for ( const node of nodes ) {
		if ( node.group ) {
			if ( node.children?.length ) {
				groups.push( node );
			}
		} else {
			ungroupedItems.push( node );
		}
	}

	return (
		<>
			{ ungroupedItems.length > 0 && (
				<Menu.Group>
					{ ungroupedItems.map( ( item ) => (
						<OmnibarMenuItem key={ item.id } node={ item } />
					) ) }
				</Menu.Group>
			) }
			{ groups.map( ( group ) => (
				<Menu.Group
					key={ group.id }
					className={
						group.variant ? `omnibar__menu-group is-${ group.variant }` : 'omnibar__menu-group'
					}
				>
					{ group.title && <Menu.GroupLabel>{ group.title }</Menu.GroupLabel> }
					{ ( group.children || [] ).map( ( item ) => (
						<OmnibarMenuItem key={ item.id } node={ item } />
					) ) }
				</Menu.Group>
			) ) }
		</>
	);
}

export function OmnibarMenu( { node, className }: { node: OmnibarNode; className?: string } ) {
	useOnView( node.onView );

	const label = node.label || node.title || '';
	const menuClassName = [ 'omnibar__menu', className, node.className, node.active && 'is-active' ]
		.filter( Boolean )
		.join( ' ' );
	const pressedWithRef = useRef< string >( undefined );
	const focusBeforeHoverRef = useRef< HTMLElement | null >( null );
	const popupRef = useRef< HTMLDivElement >( null );
	const [ isOpenedByHover, setIsOpenedByHover ] = useState( false );

	if ( ! node.children?.length ) {
		const isLink = !! node.href && ! node.disabled;
		return (
			<Button
				variant="unstyled"
				className={ menuClassName }
				render={
					isLink ? <a href={ node.href } target={ node.target } rel={ node.rel } /> : undefined
				}
				nativeButton={ ! isLink }
				disabled={ node.disabled }
				onClick={ node.onClick }
				aria-label={ label }
				title={ node.tooltip }
			>
				<OmnibarNodeContent node={ node } />
			</Button>
		);
	}

	// A mouse opens the menu by hovering, so a click follows the trigger's link. Touch and the
	// keyboard can't hover, so there a press only opens or closes the menu.
	const handleClick = ( event: React.MouseEvent ) => {
		const pressedWith = pressedWithRef.current;
		pressedWithRef.current = undefined;
		if ( node.href && ( pressedWith === 'touch' || pressedWith === 'keyboard' ) ) {
			event.preventDefault();
			return;
		}
		node.onClick?.( event );
	};

	const handleKeyDown = ( event: React.KeyboardEvent< HTMLElement > ) => {
		if ( event.key === 'Enter' || event.key === ' ' ) {
			pressedWithRef.current = 'keyboard';
		}
	};

	return (
		<Menu.Root
			modal={ false }
			onOpenChange={ ( open, { reason } ) => {
				if ( ! open ) {
					return;
				}
				const isHover = reason === 'trigger-hover';
				setIsOpenedByHover( isHover );
				focusBeforeHoverRef.current = isHover ? ( document.activeElement as HTMLElement ) : null;
			} }
			onOpenChangeComplete={ ( open ) => {
				// Opening the menu moved the focus into it, and it doesn't return it after a hover.
				const { activeElement, body } = document;
				if ( ! open && ( activeElement === body || popupRef.current?.contains( activeElement ) ) ) {
					focusBeforeHoverRef.current?.focus( { preventScroll: true } );
				}
			} }
		>
			<Menu.Trigger
				openOnHover
				delay={ 0 }
				nativeButton={ ! node.href }
				onPointerDown={ ( event ) => {
					pressedWithRef.current = event.pointerType;
				} }
				onKeyDown={ handleKeyDown }
				onClick={ handleClick }
				render={
					<Button
						variant="unstyled"
						className={ menuClassName }
						aria-label={ label }
						title={ node.tooltip }
						render={
							node.href ? (
								<a href={ node.href } target={ node.target } rel={ node.rel } />
							) : undefined
						}
						nativeButton={ ! node.href }
					>
						<OmnibarNodeContent node={ node } />
					</Button>
				}
			/>
			<Menu.Popup
				ref={ popupRef }
				className="omnibar__popover"
				width="content"
				positioner={ <Menu.Positioner sideOffset={ 0 } collisionPadding={ 0 } /> }
			>
				<AreItemsTabbableContext.Provider value={ ! isOpenedByHover }>
					<OmnibarMenuContent nodes={ node.children } />
				</AreItemsTabbableContext.Provider>
			</Menu.Popup>
		</Menu.Root>
	);
}
