import { Button } from '@wordpress/components';
import { drawerLeft, drawerRight } from '@wordpress/icons';
import { useRtl, useTranslate } from 'i18n-calypso';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';

const COLLAPSED_BODY_CLASS = 'is-reader-sidebar-collapsed';
// Turns on the layout transitions in `style.scss` for the toggle only, so spacing that changes
// while the Reader loads doesn't animate. Kept past the 150ms transition so it isn't cut short.
const TOGGLING_BODY_CLASS = 'is-reader-sidebar-toggling';
const TOGGLING_DURATION_MS = 200;
const PORTAL_HOST_CLASS = 'reader-sidebar-collapse-toggle__portal';
const STORAGE_KEY_PREFIX = 'calypso_reader_sidebar_collapsed_v1';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function getStorageKey( userId: number | null ): string | null {
	return userId ? `${ STORAGE_KEY_PREFIX }:${ userId }` : null;
}

function readCollapsedPreference( storageKey: string | null ): boolean {
	if ( ! storageKey || typeof window === 'undefined' ) {
		return false;
	}
	try {
		return window.localStorage.getItem( storageKey ) === 'true';
	} catch {
		return false;
	}
}

function writeCollapsedPreference( storageKey: string | null, isCollapsed: boolean ): void {
	if ( ! storageKey || typeof window === 'undefined' ) {
		return;
	}
	try {
		window.localStorage.setItem( storageKey, String( isCollapsed ) );
	} catch {
		// Ignore storage errors so the toggle keeps working for the current session.
	}
}

export function ReaderSidebarCollapseToggle() {
	const translate = useTranslate();
	const isRtl = useRtl();
	const currentUserId = useSelector( getCurrentUserId );
	const recordReaderTracksEvent = useRecordReaderTracksEvent();
	const storageKey = getStorageKey( currentUserId );

	const [ isCollapsed, setIsCollapsed ] = useState( () => readCollapsedPreference( storageKey ) );
	const [ portalHost, setPortalHost ] = useState< HTMLDivElement | null >( null );
	const prevStorageKeyRef = useRef( storageKey );
	const collapseButtonRef = useRef< HTMLButtonElement >( null );
	const expandButtonRef = useRef< HTMLButtonElement >( null );
	const pendingFocusRef = useRef< 'collapse' | 'expand' | null >( null );
	const togglingTimeoutRef = useRef< ReturnType< typeof setTimeout > | undefined >( undefined );

	useEffect( () => {
		if ( prevStorageKeyRef.current !== storageKey ) {
			prevStorageKeyRef.current = storageKey;
			setIsCollapsed( readCollapsedPreference( storageKey ) );
		}
	}, [ storageKey ] );

	useIsomorphicLayoutEffect( () => {
		// Insert a dedicated portal host before #primary inside #content so the expand button
		// sits outside #secondary (hidden when collapsed), inherits .is-global-sidebar-visible
		// tokens, and precedes the feed stream in keyboard tab order.
		const host = document.createElement( 'div' );
		host.className = PORTAL_HOST_CLASS;
		const contentEl = document.getElementById( 'content' );
		const primaryEl = document.getElementById( 'primary' );

		if ( contentEl ) {
			if ( primaryEl && primaryEl.parentNode === contentEl ) {
				contentEl.insertBefore( host, primaryEl );
			} else {
				contentEl.prepend( host );
			}
		} else {
			document.body.prepend( host );
		}

		setPortalHost( host );
		return () => {
			setPortalHost( null );
			host.remove();
		};
	}, [] );

	useIsomorphicLayoutEffect( () => {
		document.body.classList.toggle( COLLAPSED_BODY_CLASS, isCollapsed );
		return () => {
			document.body.classList.remove( COLLAPSED_BODY_CLASS );
		};
	}, [ isCollapsed ] );

	useEffect( () => {
		return () => {
			clearTimeout( togglingTimeoutRef.current );
			document.body.classList.remove( TOGGLING_BODY_CLASS );
		};
	}, [] );

	useEffect( () => {
		if ( pendingFocusRef.current === 'expand' && isCollapsed && portalHost ) {
			pendingFocusRef.current = null;
			expandButtonRef.current?.focus();
		} else if ( pendingFocusRef.current === 'collapse' && ! isCollapsed ) {
			pendingFocusRef.current = null;
			collapseButtonRef.current?.focus();
		}
	}, [ isCollapsed, portalHost ] );

	const handleToggle = () => {
		const nextCollapsed = ! isCollapsed;
		pendingFocusRef.current = nextCollapsed ? 'expand' : 'collapse';
		document.body.classList.add( TOGGLING_BODY_CLASS );
		clearTimeout( togglingTimeoutRef.current );
		togglingTimeoutRef.current = setTimeout(
			() => document.body.classList.remove( TOGGLING_BODY_CLASS ),
			TOGGLING_DURATION_MS
		);
		setIsCollapsed( nextCollapsed );
		writeCollapsedPreference( storageKey, nextCollapsed );
		recordReaderTracksEvent( 'calypso_reader_sidebar_toggle', {
			collapsed: nextCollapsed ? 1 : 0,
		} );
	};

	const icon = isRtl ? drawerRight : drawerLeft;

	return (
		<>
			<Button
				ref={ collapseButtonRef }
				__next40pxDefaultSize
				className="reader-sidebar__title-action reader-sidebar-collapse-toggle__collapse"
				icon={ icon }
				iconSize={ 24 }
				label={ translate( 'Collapse sidebar' ) }
				showTooltip
				aria-expanded={ ! isCollapsed }
				aria-controls="secondary"
				onClick={ handleToggle }
			/>
			{ isCollapsed &&
				portalHost &&
				createPortal(
					<Button
						ref={ expandButtonRef }
						__next40pxDefaultSize
						className="reader-sidebar__title-action reader-sidebar-collapse-toggle__expand"
						icon={ icon }
						iconSize={ 24 }
						label={ translate( 'Expand sidebar' ) }
						showTooltip
						aria-expanded={ false }
						aria-controls="secondary"
						onClick={ handleToggle }
					/>,
					portalHost
				) }
		</>
	);
}
