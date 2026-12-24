// Not `HelpIcon`, which registers the Help Center's store: this page doesn't run the Help Center.
import HelpIcon from '@automattic/help-center/src/components/help-icon-image';
import { Button, Fill } from '@wordpress/components';
import { useMediaQuery } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useEffect, useReducer, useState } from '@wordpress/element';
import { registerPlugin } from '@wordpress/plugins';
import ReactDOM from 'react-dom';
import { useCanvasMode } from './hooks/use-canvas-mode';
import { getEditorType } from './utils';
import './help-center.scss';

function HelpCenterContent( { onToggle } ) {
	const [ , forceUpdate ] = useReducer( ( x ) => x + 1, 0 );
	const isDesktop = useMediaQuery( '(min-width: 480px)' );
	const canvasMode = useCanvasMode();

	const sidebarActionsContainer = document.querySelector( '.edit-site-site-hub__actions' );
	// Set by the page when it shows the Help Center embedded, in a frame or in its own window.
	const embed = window.helpCenterEmbed;
	// The embedded Help Center can't see the editor, so it is told which block to pick guides for.
	const selectedBlock = useSelect( ( select ) => {
		const block = select( 'core/block-editor' )?.getSelectedBlock();
		const type = block && select( 'core/blocks' )?.getBlockType( block.name );

		return type?.title || type?.name || '';
	}, [] );

	useEffect( () => {
		window.helpCenterEmbedHost?.setContext( { selectedBlock } );
	}, [ selectedBlock ] );

	// Where the admin bar shows in the editor, its Help icon is the entry point, as it is where
	// the Help Center runs on the page. Read once, so the button stays put as editor modes hide it.
	const [ adminBarEntry ] = useState( () => {
		const isAdminBarInEditor =
			!! window.__experimentalAdminBarInEditor ||
			document.body.classList.contains( 'has-admin-bar-in-editor' ) ||
			( document.getElementById( 'wpadminbar' )?.offsetHeight ?? 0 ) > 0;

		return isAdminBarInEditor ? document.getElementById( 'wp-admin-bar-help-center' ) : null;
	} );

	useEffect( () => {
		// The page hides it on wide screens, where the toolbar's button would be its double.
		adminBarEntry?.style.setProperty( 'display', 'block', 'important' );

		return () => adminBarEntry?.style.removeProperty( 'display' );
	}, [ adminBarEntry ] );

	const content = (
		<>
			<Button
				className="help-center"
				href={ embed?.fallbackUrl ?? 'https://wordpress.com/help' }
				icon={ <HelpIcon /> }
				label="Help"
				size={ ! canvasMode || canvasMode === 'edit' ? 'compact' : undefined }
				target="_blank"
				onClick={ ( event ) => {
					const host = window.helpCenterEmbedHost;

					if ( host ) {
						onToggle?.( host.getState(), {
							editor_type: getEditorType(),
							canvas_mode: canvasMode,
						} );
					}

					// When the browser blocks the window, the link still opens the page in a tab.
					if ( host?.toggle() ) {
						event.preventDefault();
					}
				} }
			/>
		</>
	);

	useEffect( () => {
		// Force to re-render to ensure the sidebar is available.
		if ( canvasMode === 'view' ) {
			forceUpdate();
		}
	}, [ canvasMode ] );

	if ( canvasMode === 'view' ) {
		return sidebarActionsContainer && ReactDOM.createPortal( content, sidebarActionsContainer );
	}

	return isDesktop && ! adminBarEntry && <Fill name="PinnedItems/core">{ content }</Fill>;
}

/**
 * Adds the editor's entry point to the Help Center where the Help Center itself isn't bundled: it
 * opens the embedded one when the page has it, and links to WordPress.com otherwise.
 * @param options
 * @param options.onToggle Called with the host's state before a click on the button toggles it.
 */
export function registerHelpCenterEntryPoint( { onToggle } = {} ) {
	registerPlugin( 'jetpack-help-center', {
		render: () => {
			return <HelpCenterContent onToggle={ onToggle } />;
		},
	} );
}
