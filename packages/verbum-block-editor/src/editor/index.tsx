import {
	BlockEditorProvider,
	BlockToolbar,
	BlockTools,
	BlockList,
	BlockCanvas,
} from '@wordpress/block-editor';
import { getCompatibilityStyles } from '@wordpress/block-editor/build-module/components/iframe/get-compatibility-styles';
import { createBlock, serialize, type Block } from '@wordpress/blocks';
import { Popover, SlotFillProvider, KeyboardShortcuts } from '@wordpress/components';
import { useStateWithHistory, useResizeObserver } from '@wordpress/compose';
import { useState, useCallback, useMemo } from '@wordpress/element';
import { rawShortcut } from '@wordpress/keycodes';
import clsx from 'clsx';
import { safeParse } from '../utils';
import InitialBlockSelector from './components/InitialBlockSelector';
import { canvasStylesUrl, editorSettings } from './editor-settings';
import { EditorProps, StateWithUndoManager } from './editor-types';
import type { FC, MouseEvent } from 'react';
import './editor-style.scss';

const EDITOR_MAIN_CLASS: string = 'editor__main';
// Repeats the canvas stylesheet's transparent background, so the text stays readable if it fails to load.
const DARK_MODE_CSS = 'body { background-color: transparent; color: #fff; }';

/**
 * Editor component
 */
export const Editor: FC< EditorProps > = ( {
	initialContent = '',
	focusOnMount = true,
	onChange,
	isRTL,
	isDarkMode,
	customStyles = '',
} ) => {
	// We keep the content in state so we can access the blocks in the editor.
	const {
		value: editorContent,
		setValue,
		undo,
		redo,
	} = useStateWithHistory(
		initialContent !== '' ? safeParse( initialContent ) : [ createBlock( 'core/paragraph' ) ]
	) as unknown as StateWithUndoManager;
	const [ isEditing, setIsEditing ] = useState( false );

	// Memoize settings so the `__unstableResolvedAssets` object identity is stable
	// across renders. Block-editor 15.x keys the iframe's blob `src` off that
	// reference via a WeakMap; without memoization the iframe reloads on every
	// keystroke (the body unmounts and the editor flickers).
	const settings = useMemo( () => editorSettings( isRTL ), [ isRTL ] );

	/**
	 * This prevents the editor from copying the theme styles inside the iframe. We don't want to copy the styles inside.
	 * See: https://github.com/WordPress/gutenberg/blob/4c319590947b5f7853411e3c076861193942c6d2/packages/block-editor/src/components/iframe/index.js#L160
	 */
	const compatStylesIds = getCompatibilityStyles().map(
		( el ) => el.getAttribute( 'id' ) as string
	);

	const handleContentUpdate = useCallback(
		( content: Block[] ) => {
			setValue( content );
			onChange( serialize( content ) );
		},
		[ setValue, onChange ]
	);

	// Listen for the content height changing and update the iframe height.
	const [ contentResizeListener, { height: contentHeight } ] = useResizeObserver();

	const handleNewParagraphAfterNonTextBlock = ( event?: MouseEvent< HTMLDivElement > ): void => {
		const lastBlock = editorContent[ editorContent.length - 1 ];
		if ( lastBlock ) {
			// If this is a click event only shift focus if the click is in the root.
			// We don't want to shift focus if the click is in a block.
			if ( event ) {
				if ( ( event.target as HTMLDivElement ).dataset.isDropZone ) {
					// If the last block isn't a paragraph, add a new one.
					// This allows the user to add text after a non-text block without clicking the inserter.
					if ( lastBlock.name !== 'core/paragraph' ) {
						const newParagraph = createBlock( 'core/paragraph' );
						handleContentUpdate( [ ...editorContent, newParagraph ] );
					}
				}
			}
		}
	};

	return (
		<SlotFillProvider>
			<KeyboardShortcuts
				bindGlobal={ false }
				shortcuts={ {
					[ rawShortcut.primary( 'z' ) ]: undo,
					[ rawShortcut.primaryShift( 'z' ) ]: redo,
				} }
			>
				<BlockEditorProvider
					settings={ settings }
					value={ editorContent }
					// This allows multiple editors to be used on the same page (namely inside QueryLoop).
					useSubRegistry
					onInput={ handleContentUpdate }
					onChange={ handleContentUpdate }
				>
					<InitialBlockSelector
						editorClass={ EDITOR_MAIN_CLASS }
						focusOnMount={ focusOnMount }
						onBlockSelect={ () => setIsEditing( true ) }
					/>
					<div className={ clsx( 'editor__header', { 'is-editing': isEditing } ) }>
						<div className="editor__header-wrapper">
							<div className="editor__header-toolbar">
								<BlockToolbar hideDragHandle />
							</div>
							<Popover.Slot />
						</div>
					</div>
					<div className={ EDITOR_MAIN_CLASS }>
						<Popover.Slot />
						<BlockTools>
							<BlockCanvas
								styles={ [
									{
										// Imported here too, so the canvas styles come after, and win over, the theme
										// styles Gutenberg copies into the iframe's head.
										css:
											`@import url("${ canvasStylesUrl( isRTL ) }");` +
											( isDarkMode ? DARK_MODE_CSS : '' ) +
											customStyles,
									},
								] }
								// `null` before the first measurement; `auto` leaves the height unset as before
								// instead of falling back to the canvas's 300px default.
								height={ contentHeight ?? 'auto' }
							>
								{ /* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */ }
								<div
									className="editor__block-canvas-container wp-embed-responsive"
									onClick={ handleNewParagraphAfterNonTextBlock }
								>
									{ contentResizeListener }
									<BlockList renderAppender={ false } />
								</div>
								{ compatStylesIds.map( ( id: string ) => (
									<div hidden key={ id } id={ id }></div>
								) ) }
							</BlockCanvas>
						</BlockTools>
					</div>
				</BlockEditorProvider>
			</KeyboardShortcuts>
		</SlotFillProvider>
	);
};
