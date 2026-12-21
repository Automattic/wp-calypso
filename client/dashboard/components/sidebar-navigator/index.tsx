import { useRouterState } from '@tanstack/react-router';
import { usePrevious } from '@wordpress/compose';
import clsx from 'clsx';
import { Children, isValidElement, useLayoutEffect, useMemo, useRef } from 'react';
import { SidebarNavigatorContext } from './context';
import SidebarNavigatorScreen from './sidebar-navigator-screen';
import { useScrollEdges } from './use-scroll-edges';
import type { SidebarNavigatorScreenProps } from './sidebar-navigator-screen';
import type { ReactElement } from 'react';

interface SidebarNavigatorProps {
	children: React.ReactNode;
}

import './style.scss';

/**
 * Walks up the segments of a route ID to find the nearest parent screen path.
 *
 * Example: given routeId `/sites/$siteSlug` and screen paths `['/', '/sites/$siteSlug', '/me']`,
 * it tries `/sites` (no match), then `/` (match) → returns `/`.
 */
function findParentPath( routeId: string | undefined, screenPaths: string[] ): string | undefined {
	if ( ! routeId ) {
		return undefined;
	}
	const parts = routeId.split( '/' );
	while ( parts.length > 1 ) {
		parts.pop();
		const candidate = parts.join( '/' ) || '/';
		if ( screenPaths.includes( candidate ) ) {
			return candidate;
		}
	}
	return undefined;
}

/**
 * Determines the active screen by matching `Screen` children's `path` props
 * against the current TanStack Router route, and provides `activePath` and
 * `isBack` to screens via context.
 *
 * When no screen path matches a route ID directly, it walks up the deepest
 * route ID's segments to find the nearest parent screen.
 *
 * Usage:
 * ```
 * <SidebarNavigator>
 *   <SidebarNavigator.Screen path="/">
 *     <PrimaryMenu />
 *   </SidebarNavigator.Screen>
 *   <SidebarNavigator.Screen path="/sites/$siteSlug">
 *     <SiteSidebar />
 *   </SidebarNavigator.Screen>
 * </SidebarNavigator>
 * ```
 *
 * The navigator takes the sidebar's leftover height and scrolls on its own,
 * so whatever sits below it in the sidebar (such as a promo) stays in view.
 * Its edges fade out where there is more to scroll to.
 */
function SidebarNavigatorBase( { children }: SidebarNavigatorProps ) {
	const allMatches = useRouterState( { select: ( s ) => s.matches } );

	// Ignore unresolved matches so a not-found route falls back to the primary
	// menu instead of that route's dataless sidebar screen.
	const matches = allMatches.filter( ( m ) => m.status !== 'notFound' && m.status !== 'error' );

	const screens = Children.toArray( children ).filter(
		( child ): child is ReactElement< SidebarNavigatorScreenProps > =>
			isValidElement( child ) && child.type === SidebarNavigatorScreen
	);

	const screenPaths = screens.map( ( s ) => s.props.path );

	// Find the active path: exact match, then nearest parent, then the root screen.
	const routeId = matches[ matches.length - 1 ]?.routeId;
	const activePath =
		screenPaths.find( ( sp ) => matches.some( ( m ) => m.routeId === sp ) ) ??
		findParentPath( routeId, screenPaths ) ??
		screenPaths[ 0 ];

	const previousPath = usePrevious( activePath );
	const isBack =
		activePath !== previousPath && activePath === findParentPath( previousPath, screenPaths );

	const contextValue = useMemo( () => ( { activePath, isBack } ), [ activePath, isBack ] );

	const scrollRef = useRef< HTMLDivElement >( null );
	const contentRef = useRef< HTMLDivElement >( null );
	const { canScrollUp, canScrollDown } = useScrollEdges( scrollRef, contentRef );

	// Each screen starts at the top, so opening a site doesn't hide its header
	// (Back to Sites) above where the last screen was scrolled to. The router's
	// scroll restoration would carry the old position over too, so each screen
	// gets its own restoration ID: moving within a screen keeps its place, and
	// going back restores it, but a new screen isn't handed another's position.
	useLayoutEffect( () => {
		if ( scrollRef.current ) {
			scrollRef.current.scrollTop = 0;
		}
	}, [ activePath ] );

	return (
		<SidebarNavigatorContext.Provider value={ contextValue }>
			<div
				ref={ scrollRef }
				data-scroll-restoration-id={ `sidebar-navigator-${ activePath }` }
				className={ clsx( 'dashboard-sidebar-navigator', {
					'can-scroll-up': canScrollUp,
					'can-scroll-down': canScrollDown,
				} ) }
			>
				<div ref={ contentRef } className="dashboard-sidebar-navigator__content">
					{ children }
				</div>
			</div>
		</SidebarNavigatorContext.Provider>
	);
}

const SidebarNavigator = Object.assign( SidebarNavigatorBase, {
	Screen: SidebarNavigatorScreen,
} );

export default SidebarNavigator;
