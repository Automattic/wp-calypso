/**
 * External Dependencies
 */
import useRaiseOnFocus from '@automattic/agents-manager/src/hooks/use-raise-on-focus';
import { useWindowDimensions } from '@automattic/viewport';
import { useMobileBreakpoint } from '@automattic/viewport-react';
import { Card } from '@wordpress/components';
import {
	useConstrainedTabbing,
	useFocusOnMount,
	useFocusReturn,
	useMergeRefs,
} from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import clsx from 'clsx';
import { useRef, useEffect, useCallback, FC, useState } from 'react';
import Draggable, { DraggableProps } from 'react-draggable';
/**
 * Internal Dependencies
 */
import { useFeatureConfig, useHelpCenterContext } from '../contexts/HelpCenterContext';
import { DRAG_HANDLE_SELECTOR } from '../embed/protocol';
import { useActionHooks } from '../hooks';
import { useHelpCenterTracksEvent } from '../hooks/use-help-center-tracks-event';
import { HELP_CENTER_STORE } from '../stores';
import { Container } from '../types';
import HelpCenterContent from './help-center-content';
import HelpCenterFooter from './help-center-footer';
import HelpCenterHeader from './help-center-header';
import { ZendeskStagingNotice } from './help-center-zendesk-staging-notice';
import { PersistentRouter } from './persistent-router';
import type { HelpCenterSelect } from '@automattic/data-stores';
interface OptionalDraggableProps extends Partial< DraggableProps > {
	draggable: boolean;
	children?: React.ReactNode;
}

const DEFAULT_POSITION = { x: 0, y: 0 };

const OptionalDraggable: FC< OptionalDraggableProps > = ( { draggable, ...props } ) => {
	const dims = useWindowDimensions();
	const [ position, setPosition ] = useState( { x: 0, y: 0 } );
	// Where the panel was dragged to. `position` can differ while a larger panel is kept on the screen.
	const draggedTo = useRef( DEFAULT_POSITION );

	useEffect( () => {
		// Reset drag position when window dimensions change
		draggedTo.current = DEFAULT_POSITION;
		setPosition( DEFAULT_POSITION );
	}, [ dims.width, dims.height ] );

	const { nodeRef } = props;

	useEffect( () => {
		const node = nodeRef?.current;
		if ( ! draggable || ! node || typeof ResizeObserver === 'undefined' ) {
			return;
		}

		// The panel grows up and to the left, so one dragged that way could grow off the screen. Keep
		// it on the screen, and return it to where it was dragged once it fits there again.
		const observer = new ResizeObserver( () => {
			const x = Math.max( draggedTo.current.x, -node.offsetLeft );
			const y = Math.max( draggedTo.current.y, -node.offsetTop );
			setPosition( ( current ) => ( current.x === x && current.y === y ? current : { x, y } ) );
		} );
		observer.observe( node );

		return () => observer.disconnect();
	}, [ draggable, nodeRef ] );

	return (
		<Draggable
			position={ draggable ? position : DEFAULT_POSITION }
			onDrag={ ( _, { x, y } ) => {
				if ( draggable ) {
					draggedTo.current = { x, y };
					setPosition( { x, y } );
				}
			} }
			bounds="body"
			{ ...props }
		/>
	);
};

const HelpCenterContainer: React.FC< Container > = ( {
	handleClose,
	hidden,
	currentRoute,
	fullScreen = false,
	hasPanelControls = ! fullScreen,
} ) => {
	const { isShown, isMinimizedInStore } = useSelect( ( select ) => {
		const store = select( HELP_CENTER_STORE ) as HelpCenterSelect;
		return {
			isShown: store.isHelpCenterShown(),
			isMinimizedInStore: store.getIsMinimized(),
		};
	}, [] );
	const { setIsMinimized } = useDispatch( HELP_CENTER_STORE );
	// A window is all its page shows, so it is always open, and it can't be brought back from
	// minimized, so it never is. A frame opens and closes like the panel.
	const show = isShown || ( fullScreen && ! hasPanelControls );
	const isMinimized = isMinimizedInStore && hasPanelControls;

	useEffect( () => {
		// The saved state of another page can arrive minimized; children read it from the store.
		if ( ! hasPanelControls && isMinimizedInStore ) {
			setIsMinimized( false );
		}
	}, [ hasPanelControls, isMinimizedInStore, setIsMinimized ] );
	const { sectionName } = useHelpCenterContext();
	const recordTracksEvent = useHelpCenterTracksEvent();
	const nodeRef = useRef< HTMLDivElement >( null );
	// The full-screen layout is the mobile sheet at any width.
	const isMobile = useMobileBreakpoint() || fullScreen;
	const [ node, setNode ] = useState< HTMLElement | null >( null );
	const { article } = useFeatureConfig();
	const [ isGuideExpanded, setIsGuideExpanded ] = useState( true );
	const classNames = clsx( 'help-center__container', isMobile ? 'is-mobile' : 'is-desktop', {
		'is-minimized': isMinimized,
		'is-guide-expanded': article.expandable && isGuideExpanded,
		'is-full-screen': fullScreen,
		'is-window': fullScreen && ! hasPanelControls,
	} );

	useActionHooks();

	const onDismiss = useCallback( () => {
		handleClose();
		recordTracksEvent( 'calypso_inlinehelp_close', {
			section: sectionName,
		} );
	}, [ handleClose, recordTracksEvent, sectionName ] );

	const focusReturnRef = useFocusReturn();

	// Focus the dialog itself on open so keyboard/screen-reader users land in
	// the Help Center (announcing its title) instead of having to tab through
	// the whole page to reach it. On desktop the dialog is deliberately
	// non-modal — no focus trap — so users can keep interacting with the page
	// underneath. The mobile sheet covers the viewport behind a scrim, so there
	// it presents as modal: constrain tabbing to match.
	const focusOnMountRef = useFocusOnMount( true );
	const constrainedTabbingRef = useConstrainedTabbing();
	const isModalSheet = isMobile && ! isMinimized;

	const cardMergeRefs = useMergeRefs< HTMLDivElement >( [
		nodeRef,
		setNode,
		focusReturnRef,
		focusOnMountRef,
		isModalSheet ? constrainedTabbingRef : null,
	] );

	const shouldCloseOnEscapeRef = useRef( false );

	// Without its own controls the Help Center is a window, which Escape must not close.
	shouldCloseOnEscapeRef.current = !! show && ! hidden && ! isMinimized && hasPanelControls;

	useEffect( () => {
		const handleKeydown = ( e: KeyboardEvent ) => {
			if ( e.key === 'Escape' && shouldCloseOnEscapeRef.current ) {
				onDismiss();
			}
		};

		document.addEventListener( 'keydown', handleKeydown );
		return () => {
			document.removeEventListener( 'keydown', handleKeydown );
		};
	}, [ shouldCloseOnEscapeRef, onDismiss ] );

	useRaiseOnFocus( node, ! isMinimized );

	if ( ! show || hidden ) {
		return null;
	}

	return (
		<PersistentRouter>
			<OptionalDraggable
				draggable={ ! isMobile && ! isMinimized }
				nodeRef={ nodeRef }
				handle={ DRAG_HANDLE_SELECTOR }
				bounds="body"
			>
				<Card
					className={ classNames }
					ref={ cardMergeRefs }
					role="dialog"
					aria-modal={ isModalSheet || undefined }
					aria-labelledby="header-text"
					tabIndex={ -1 }
				>
					<HelpCenterHeader
						onDismiss={ onDismiss }
						hasPanelControls={ hasPanelControls }
						isGuideExpanded={ isGuideExpanded }
						onToggleGuideExpanded={
							isMobile ? undefined : () => setIsGuideExpanded( ( expanded ) => ! expanded )
						}
					/>
					{ ! isMinimized && <ZendeskStagingNotice /> }
					<HelpCenterContent currentRoute={ currentRoute } fullScreen={ fullScreen } />
					{ ! isMinimized && <HelpCenterFooter /> }
				</Card>
			</OptionalDraggable>
		</PersistentRouter>
	);
};

export default HelpCenterContainer;
