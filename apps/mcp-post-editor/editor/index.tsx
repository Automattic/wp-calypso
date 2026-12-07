import {
	BlockEditorProvider,
	BlockList,
	BlockToolbar,
	BlockTools,
	ObserveTyping,
	WritingFlow,
	__unstableEditorStyles as EditorStyles,
} from '@wordpress/block-editor';
import { parse, serialize, type Block as BlockInstance } from '@wordpress/blocks';
import { Button, Popover, SlotFillProvider } from '@wordpress/components';
import {
	useEffect,
	useLayoutEffect,
	useMemo,
	useReducer,
	useRef,
	useState,
} from '@wordpress/element';
import { isKeyboardEvent } from '@wordpress/keycodes';
import { createUndoManager, type UndoManager } from '@wordpress/undo-manager';
import {
	AskAssistant,
	AssistantChips,
	SelectionReporter,
	type Prompt,
	type TextSelection,
} from './assistant';
import './blocks';
import { AgentChanges, ChangedBlocks, type AgentChange, type Decision } from './changes';
import type { EditorSelection } from './selection-context';
import type { ClipboardEvent, CSSProperties, KeyboardEvent } from 'react';

export type EditorPost = { id: string; title: string; content: string; revision: number };

type Props = {
	post?: EditorPost;
	styles: { css: string }[];
	readOnly: boolean;
	status: string;
	statusTitle?: string;
	location?: string;
	isError: boolean;
	notices: string[];
	isFullscreen: boolean;
	height: string;
	onChange: ( post: { title: string; content: string } ) => void;
	changes: AgentChange[];
	accepted?: { ids: string[]; label: string };
	onDecide: ( decision: Decision, ids: string[] ) => void;
	isSaving: boolean;
	onSave: () => void;
	mergeConflict: boolean;
	onMergeConflict: ( keepLocal: boolean ) => void;
	conflict?: string;
	onConflict: ( choice: 'keep' | 'dismiss' ) => void;
	canMessage: boolean;
	onPrompt: ( prompt: Prompt ) => void;
	onAsk: ( question: string, selection: TextSelection ) => void;
	onSelect: ( selection?: EditorSelection ) => void;
	isCovered: boolean;
};

function keepUnchanged( current: BlockInstance[], next: BlockInstance[] ) {
	const unused = current.map( ( block ) => ( { block, markup: serialize( block ) } ) );
	return next.map( ( block ) => {
		const markup = serialize( block );
		const index = unused.findIndex( ( item ) => item.markup === markup );
		return index < 0 ? block : unused.splice( index, 1 )[ 0 ].block;
	} );
}

type History = { manager: UndoManager< BlockInstance[] >; value: BlockInstance[] };
type HistoryAction =
	| { type: 'record'; value: BlockInstance[]; isStaged: boolean }
	| { type: 'undo' | 'redo' }
	| { type: 'reset'; value: BlockInstance[] };

const newHistory = ( value: BlockInstance[] ): History => ( {
	manager: createUndoManager(),
	value,
} );

function historyReducer( state: History, action: HistoryAction ): History {
	switch ( action.type ) {
		case 'record':
			state.manager.addRecord(
				[ { id: 'blocks', changes: { blocks: { from: state.value, to: action.value } } } ],
				action.isStaged
			);
			return { ...state, value: action.value };
		case 'undo':
		case 'redo': {
			const record = action.type === 'undo' ? state.manager.undo() : state.manager.redo();
			if ( ! record ) {
				return state;
			}
			const { from, to } = record[ 0 ].changes.blocks;
			return { ...state, value: action.type === 'undo' ? from : to };
		}
		case 'reset':
			return newHistory( action.value );
	}
}

const PLAIN_TEXT_ONLY = ( () => {
	try {
		const element = document.createElement( 'div' );
		element.contentEditable = 'plaintext-only';
		return element.contentEditable === 'plaintext-only';
	} catch {
		return false;
	}
} )();

export function TitleField( {
	value,
	readOnly,
	isChanged,
	onChange,
}: {
	value: string;
	readOnly: boolean;
	isChanged: boolean;
	onChange: ( title: string ) => void;
} ) {
	const ref = useRef< HTMLHeadingElement >( null );
	useLayoutEffect( () => {
		if ( ref.current && ref.current.textContent !== value ) {
			ref.current.textContent = value;
		}
	}, [ value ] );
	const onPaste = ( event: ClipboardEvent ) => {
		event.preventDefault();
		const text = event.clipboardData.getData( 'text/plain' ).replace( /\s*\n\s*/g, ' ' );
		document.execCommand( 'insertText', false, text );
	};
	return (
		<div className="mcp-post-editor__title is-layout-constrained has-global-padding">
			{ /* eslint-disable-next-line jsx-a11y/heading-has-content */ }
			<h1
				ref={ ref }
				className={ `wp-block wp-block-post-title editor-post-title editor-post-title__input${
					isChanged ? ' is-agent-changed' : ''
				}${ value ? '' : ' is-empty' }` }
				contentEditable={ ! readOnly && ( PLAIN_TEXT_ONLY ? 'plaintext-only' : true ) }
				suppressContentEditableWarning
				// eslint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role
				role="textbox"
				aria-label="Add title"
				aria-readonly={ readOnly }
				data-placeholder="Add title"
				onInput={ ( event ) =>
					onChange( ( event.currentTarget.textContent ?? '' ).replace( /\n/g, ' ' ) )
				}
				onKeyDown={ ( event ) =>
					event.key === 'Enter' && ! event.nativeEvent.isComposing && event.preventDefault()
				}
				onPaste={ onPaste }
			/>
		</div>
	);
}

function Canvas( {
	post,
	styles,
	readOnly,
	changes,
	onChange,
	onSelect,
}: Pick< Props, 'styles' | 'readOnly' | 'onChange' | 'changes' | 'onSelect' > & {
	post: EditorPost;
} ) {
	const [ history, dispatch ] = useReducer( historyReducer, post.content, ( content ) =>
		newHistory( parse( content ) )
	);
	const blocks = history.value;
	const [ title, setTitle ] = useState( post.title );
	const reported = useRef( { title: post.title, content: serialize( blocks ) } );
	const revision = useRef( post.revision );
	const onChangeRef = useRef( onChange );
	onChangeRef.current = onChange;
	const blocksRef = useRef( blocks );
	blocksRef.current = blocks;

	useLayoutEffect( () => {
		if ( post.revision === revision.current ) {
			return;
		}
		revision.current = post.revision;
		const next = keepUnchanged( blocksRef.current, parse( post.content ) );
		reported.current = { title: post.title, content: serialize( next ) };
		dispatch( { type: 'reset', value: next } );
		setTitle( post.title );
	}, [ post ] );

	useEffect( () => {
		const content = serialize( blocks );
		if ( content === reported.current.content && title === reported.current.title ) {
			return;
		}
		reported.current = { title, content };
		onChangeRef.current( { title, content } );
	}, [ blocks, title ] );

	const onKeyDown = ( event: KeyboardEvent ) => {
		if ( event.target instanceof Element && event.target.closest( '.editor-post-title' ) ) {
			return;
		}
		const key = event.nativeEvent;
		const undo = isKeyboardEvent.primary( key, 'z' );
		const redo = isKeyboardEvent.primaryShift( key, 'z' ) || isKeyboardEvent.primary( key, 'y' );
		if ( undo || redo ) {
			event.preventDefault();
			dispatch( { type: undo ? 'undo' : 'redo' } );
		}
	};

	const settings = useMemo(
		() => ( {
			hasFixedToolbar: true,
			isPreviewMode: readOnly,
		} ),
		[ readOnly ]
	);

	return (
		<BlockEditorProvider
			value={ blocks }
			settings={ settings }
			onInput={ ( next: BlockInstance[] ) =>
				dispatch( { type: 'record', value: next, isStaged: true } )
			}
			onChange={ ( next: BlockInstance[] ) =>
				dispatch( { type: 'record', value: next, isStaged: false } )
			}
		>
			{ ! readOnly && <SelectionReporter onSelect={ onSelect } /> }
			{ ! readOnly && (
				<div className="mcp-post-editor__toolbar">
					<BlockToolbar hideDragHandle />
				</div>
			) }
			<BlockTools className="mcp-post-editor__canvas">
				<EditorStyles
					styles={ styles }
					scope=":where(.editor-styles-wrapper)"
					transformOptions={ { ignoredSelectors: [ /\.editor-styles-wrapper/gi ] } }
				/>
				<ChangedBlocks indexes={ changes.flatMap( ( change ) => change.block_index ?? [] ) } />
				<WritingFlow className="editor-styles-wrapper" onKeyDown={ onKeyDown }>
					<ObserveTyping>
						<TitleField
							value={ title }
							readOnly={ readOnly }
							isChanged={ changes.some( ( change ) => change.block_index === null ) }
							onChange={ ( next ) => setTitle( next ) }
						/>
						<BlockList className="is-layout-constrained has-global-padding" />
					</ObserveTyping>
				</WritingFlow>
			</BlockTools>
		</BlockEditorProvider>
	);
}

export function PostEditor( {
	post,
	status,
	statusTitle,
	location,
	isError,
	notices,
	isFullscreen,
	height,
	accepted,
	onDecide,
	isSaving,
	onSave,
	mergeConflict,
	onMergeConflict,
	conflict,
	onConflict,
	canMessage,
	onPrompt,
	onAsk,
	onSelect,
	isCovered,
	...canvas
}: Props ) {
	const { readOnly } = canvas;
	return (
		<SlotFillProvider>
			<div
				className={ `mcp-post-editor${ isFullscreen ? ' is-fullscreen' : '' }` }
				style={ { '--mcp-post-editor-height': height } as CSSProperties }
				inert={ isCovered }
			>
				<div className="mcp-post-editor__bar">
					<p
						className={ `mcp-post-editor__status${ isError ? ' is-error' : '' }` }
						role="status"
						title={ statusTitle }
					>
						{ status }
					</p>
					{ location && (
						<p className="mcp-post-editor__location" title={ location }>
							{ location }
						</p>
					) }
					<div className="mcp-post-editor__actions">
						{ ! readOnly && <AssistantChips canMessage={ canMessage } onPrompt={ onPrompt } /> }
						{ ! readOnly && (
							<button
								type="button"
								className="mcp-post-editor__chip is-primary"
								aria-busy={ isSaving }
								disabled={ isSaving || mergeConflict || ! post }
								onClick={ onSave }
							>
								Save
							</button>
						) }
					</div>
				</div>
				{ ! readOnly && mergeConflict && (
					<div className="mcp-post-editor__conflict" role="alert">
						<p>Your edits overlap with changes from the session. Choose which version to keep.</p>
						<div className="mcp-post-editor__change-actions">
							<Button size="compact" variant="primary" onClick={ () => onMergeConflict( true ) }>
								Keep my edits
							</Button>
							<Button size="compact" variant="secondary" onClick={ () => onMergeConflict( false ) }>
								Use session version
							</Button>
						</div>
					</div>
				) }
				{ ! readOnly && conflict && (
					<div className="mcp-post-editor__conflict" role="alert">
						<p>The post changed on WordPress.com since you opened it.</p>
						<div className="mcp-post-editor__change-actions">
							<Button
								size="compact"
								variant="primary"
								disabled={ isSaving }
								onClick={ () => onConflict( 'keep' ) }
							>
								Keep mine
							</Button>
							<Button size="compact" variant="tertiary" onClick={ () => onConflict( 'dismiss' ) }>
								Dismiss
							</Button>
						</div>
					</div>
				) }
				{ notices.length > 0 && (
					<p className="mcp-post-editor__error" role="alert">
						{ notices.join( '\n' ) }
					</p>
				) }
				<AgentChanges changes={ canvas.changes } accepted={ accepted } onDecide={ onDecide } />
				{ post && (
					<Canvas
						key={ `${ post.id }${ readOnly ? ':read-only' : '' }` }
						post={ post }
						onSelect={ onSelect }
						{ ...canvas }
					/>
				) }
				<div className="mcp-post-editor__dock">
					{ ! readOnly && <AskAssistant canMessage={ canMessage } onAsk={ onAsk } /> }
				</div>
			</div>
			<Popover.Slot />
		</SlotFillProvider>
	);
}
