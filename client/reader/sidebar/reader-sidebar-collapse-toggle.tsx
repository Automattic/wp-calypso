import { Button } from '@wordpress/components';
import { drawerLeft, drawerRight } from '@wordpress/icons';
import { useRtl, useTranslate } from 'i18n-calypso';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { useRecordReaderTracksEvent } from 'calypso/state/reader/analytics/useRecordReaderTracksEvent';

const COLLAPSED_BODY_CLASS = 'is-reader-sidebar-collapsed';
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
	const prevStorageKeyRef = useRef( storageKey );
	const collapseButtonRef = useRef< HTMLButtonElement >( null );
	const expandButtonRef = useRef< HTMLButtonElement >( null );
	const pendingFocusRef = useRef< 'collapse' | 'expand' | null >( null );

	useEffect( () => {
		if ( prevStorageKeyRef.current !== storageKey ) {
			prevStorageKeyRef.current = storageKey;
			setIsCollapsed( readCollapsedPreference( storageKey ) );
		}
	}, [ storageKey ] );

	useIsomorphicLayoutEffect( () => {
		document.body.classList.toggle( COLLAPSED_BODY_CLASS, isCollapsed );
		return () => {
			document.body.classList.remove( COLLAPSED_BODY_CLASS );
		};
	}, [ isCollapsed ] );

	useEffect( () => {
		if ( pendingFocusRef.current === 'expand' && isCollapsed ) {
			pendingFocusRef.current = null;
			expandButtonRef.current?.focus();
		} else if ( pendingFocusRef.current === 'collapse' && ! isCollapsed ) {
			pendingFocusRef.current = null;
			collapseButtonRef.current?.focus();
		}
	}, [ isCollapsed ] );

	const handleToggle = () => {
		const nextCollapsed = ! isCollapsed;
		pendingFocusRef.current = nextCollapsed ? 'expand' : 'collapse';
		setIsCollapsed( nextCollapsed );
		writeCollapsedPreference( storageKey, nextCollapsed );
		recordReaderTracksEvent( 'calypso_reader_sidebar_toggle', {
			collapsed: nextCollapsed ? 1 : 0,
		} );
	};

	const icon = isRtl ? drawerRight : drawerLeft;
	// Portal into #content so the expand button stays outside #secondary (which becomes
	// visibility: hidden when collapsed) while inheriting .is-global-sidebar-visible tokens.
	const portalTarget =
		typeof document !== 'undefined'
			? ( document.getElementById( 'content' ) ?? document.body )
			: null;

	return (
		<>
			<Button
				ref={ collapseButtonRef }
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
				portalTarget &&
				createPortal(
					<Button
						ref={ expandButtonRef }
						className="reader-sidebar-collapse-toggle__expand"
						icon={ icon }
						iconSize={ 24 }
						label={ translate( 'Expand sidebar' ) }
						showTooltip
						aria-expanded={ false }
						aria-controls="secondary"
						onClick={ handleToggle }
					/>,
					portalTarget
				) }
		</>
	);
}
