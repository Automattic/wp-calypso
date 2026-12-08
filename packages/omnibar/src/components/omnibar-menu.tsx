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

/** Lets the pointer cut the corner between a trigger and its menu. */
const HOVER_CLOSE_DELAY = 150;

/**
 * The last focused element outside the menus. They share it, because the pointer can move the
 * focus from one menu to the next.
 */
let focusBeforeMenus: HTMLElement | null = null;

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
	const closeTimeoutRef = useRef< ReturnType< typeof setTimeout > >( undefined );
	const popupRef = useRef< HTMLDivElement >( null );
	const [ isOpen, setIsOpen ] = useState( false );
	const [ isOpenedByHover, setIsOpenedByHover ] = useState( false );

	useEffect( () => () => clearTimeout( closeTimeoutRef.current ), [] );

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

	// The trigger's `openOnHover` would make the rest of the page ignore the pointer until it moves
	// off the menu, so clicks that don't move it first would fail.
	const handleTriggerPointerEnter = ( event: React.PointerEvent ) => {
		if ( event.pointerType !== 'mouse' ) {
			return;
		}
		clearTimeout( closeTimeoutRef.current );
		if ( ! isOpen ) {
			setIsOpenedByHover( true );
			setIsOpen( true );
		}
	};

	const handlePointerLeave = ( event: React.PointerEvent ) => {
		if ( event.pointerType === 'mouse' ) {
			clearTimeout( closeTimeoutRef.current );
			closeTimeoutRef.current = setTimeout( () => setIsOpen( false ), HOVER_CLOSE_DELAY );
		}
	};

	const handlePopupFocus = ( { relatedTarget }: React.FocusEvent ) => {
		if ( ! relatedTarget?.closest( '[role="menu"]' ) ) {
			focusBeforeMenus = relatedTarget as HTMLElement | null;
		}
	};

	// A menu takes the focus even when it opens on hover. Give it back, unless it has moved on. The
	// body has the focus if the menu is already gone.
	const getFinalFocus = () => {
		if ( ! isOpenedByHover ) {
			return true;
		}
		const { activeElement, body } = document;
		const isFocusInMenu = activeElement === body || popupRef.current?.contains( activeElement );
		return ( isFocusInMenu && focusBeforeMenus ) || false;
	};

	return (
		<Menu.Root
			modal={ false }
			open={ isOpen }
			onOpenChange={ ( open, { reason } ) => {
				// A mouse closes the menu by leaving it.
				if ( ! open && reason === 'trigger-press' && pressedWithRef.current === 'mouse' ) {
					return;
				}
				if ( open ) {
					setIsOpenedByHover( false );
				}
				setIsOpen( open );
			} }
		>
			<Menu.Trigger
				nativeButton={ ! node.href }
				onPointerEnter={ handleTriggerPointerEnter }
				onPointerLeave={ handlePointerLeave }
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
				finalFocus={ getFinalFocus }
				onFocus={ handlePopupFocus }
				onPointerEnter={ () => clearTimeout( closeTimeoutRef.current ) }
				onPointerLeave={ handlePointerLeave }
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
