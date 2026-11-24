import { App } from '@modelcontextprotocol/ext-apps/app-with-deps';
import { createElement, createRoot, flushSync, Fragment } from '@wordpress/element';
import { PostEditor, type EditorPost } from './editor';
import { type Prompt, type TextSelection } from './editor/assistant';
import { joinBlocks, splitBlocks } from './editor/blocks';
import { changeLabel, type AgentChange, type Decision } from './editor/changes';
import { Loader } from './editor/loader';
import { mergePost } from './editor/merge';
import sanitize from './editor/sanitize';
import { quoted, selectionContext, type EditorSelection } from './editor/selection-context';
import { applySiteStyles } from './site-styles';
import './style.scss';

type ToolResult = Awaited< ReturnType< App[ 'callServerTool' ] > >;
type HostContext = NonNullable< ReturnType< App[ 'getHostContext' ] > >;
type OpenResult = {
	site: { id: number; url: string };
	post: { id: number; title: string; link?: string | false };
	content: string;
	version: number;
	resumed?: boolean;
	conflict?: Conflict;
};
type Conflict = { remote_modified: string };
type StateResult = {
	version: number;
	changed: boolean;
	title?: string;
	content?: string;
	changes?: ( AgentChange & { status?: string } )[];
	conflict?: Conflict;
};
type SaveResult = {
	saved: boolean;
	autosave_id?: number;
	version?: number;
	pending_changes?: number;
	stale?: boolean;
	conflict?: Conflict;
};
type UpdateResult = { version: number; conflict?: boolean };
type ConfigResult = {
	styles?: { css: string }[];
	assets_styles?: string;
	font_faces_html?: string;
};
type Post = { title: string; content: string };
declare global {
	interface Window {
		openai?: { sendFollowUpMessage?: ( args: { prompt: string } ) => Promise< void > };
	}
}

const POLL_INTERVAL = 2000;
const MAX_POLL_INTERVAL = 30000;
const SAVE_DELAY = 1000;
const SAVE_RETRIES = 2;
const CONFIG_ATTEMPTS = 3;
const CONFIG_TIMEOUT = 10000;
const STYLES_WAIT = 4000;
const INLINE_HEIGHT = 560;
const UNDO_TIME = 30000;
const LINK_PROTOCOLS = [ 'http:', 'https:', 'mailto:' ];
const PROMPTS: Record< Prompt, [ string, ( where: string ) => string ] > = {
	review: [
		'Editorial feedback',
		( where ) =>
			`Review my post (${ where }, open in the editor) for structure, headings, paragraph length and flow, and give me the feedback here. Read it with wpcom-post-editor-read. Don’t change the post, and don’t use the browser or wp-admin.`,
	],
};

const root =
	document.getElementById( 'mcp-post-editor' ) ??
	document.body.appendChild(
		Object.assign( document.createElement( 'div' ), { id: 'mcp-post-editor' } )
	);
const reactRoot = createRoot( root );

const app = new App(
	{ name: 'wpcom-post-editor', version: '0.0.1' },
	{ availableDisplayModes: [ 'inline', 'fullscreen' ] }
);
const panelId = `${ Date.now() }-${ Math.random().toString( 36 ).slice( 2 ) }`;
let post: { wpcom_site: string; post_id: number } | undefined;
let siteUrl = '';
let postUrl = '';
let version = 0;
let polls = 0;
let error = '';
let statusMessage = '';
let timer: ReturnType< typeof setTimeout > | undefined;
let pollDelay = POLL_INTERVAL;
let changesLoaded = false;
let polling = false;
let stopped = false;
let opens = 0;
let noServerTools = false;
let channel: BroadcastChannel | undefined;
const persistentErrors: { open?: string; config?: string; host?: string; save?: string } = {};
let styles: ConfigResult[ 'styles' ] = [];
let hostContext: HostContext = {};
let connected = false;
let loading = true;
let stylesReady = false;
let stylesTimer: ReturnType< typeof setTimeout > | undefined;

let base: Post = { title: '', content: '' };
let local: Post = base;
let editorPost: EditorPost | undefined;
let titleChanged = false;
let saveTimer: ReturnType< typeof setTimeout > | undefined;
let saving = false;
let saveQueued = false;
let saveStarts = 0;
let saveEnded: Promise< void > = Promise.resolve();
let unconfirmed: Post | undefined;
let lastUpdate: Promise< UpdateResult > | undefined;
let preview: { source?: Post; editor?: EditorPost; post?: EditorPost } = {};

let changes: AgentChange[] = [];
const seenChanges = new Map< string, AgentChange >();
const decided = new Set< string >();
type Decisions = Record< Decision, string[] >;
const noDecisions = (): Decisions => ( { accept: [], reject: [], undo: [] } );
let decisions = noDecisions();
let accepted: { ids: string[]; label: string; timer: ReturnType< typeof setTimeout > } | undefined;
const hasDecisions = ( list: Decisions ) => Object.values( list ).some( ( ids ) => ids.length );
const decisionArgs = ( list: Decisions ) => ( {
	...( list.accept.length && { accept_change_ids: list.accept } ),
	...( list.reject.length && { reject_change_ids: list.reject } ),
	...( list.undo.length && { undo_change_ids: list.undo } ),
} );

let conflict: string | undefined;
let dismissedConflict: string | undefined;
let mergeConflict: Post | undefined;
let savingPost = false;
let lastContext: string | undefined = '';

function previewPost() {
	if ( preview.source !== local || preview.editor !== editorPost ) {
		preview = {
			source: local,
			editor: editorPost,
			post: editorPost && { ...editorPost, ...local, content: sanitize( local.content ) },
		};
	}
	return preview.post;
}

function render() {
	if ( loading && ( error || ( connected && editorPost && stylesReady ) ) ) {
		loading = false;
		clearTimeout( stylesTimer );
	}
	reactRoot.render(
		createElement(
			Fragment,
			null,
			loading && ! editorPost ? null : renderEditor(),
			loading
				? createElement( Loader, {
						status: editorPost ? 'Loading the site’s styles…' : statusMessage,
					} )
				: null
		)
	);
}

function revealStyles() {
	stylesReady = true;
	render();
}

function renderEditor() {
	const { displayMode, containerDimensions } = hostContext;
	const isFullscreen = displayMode === 'fullscreen';
	const fixedHeight =
		containerDimensions && 'height' in containerDimensions ? containerDimensions.height : undefined;
	const maxHeight =
		containerDimensions && 'maxHeight' in containerDimensions
			? containerDimensions.maxHeight
			: undefined;
	let height = '100vh';
	if ( fixedHeight ) {
		height = `${ fixedHeight }px`;
	} else if ( ! isFullscreen ) {
		height = `${ Math.min( maxHeight ?? INLINE_HEIGHT, INLINE_HEIGHT ) }px`;
	}
	const readOnly = noServerTools || stopped;
	return createElement( PostEditor, {
		post: readOnly ? previewPost() : editorPost,
		styles: styles ?? [],
		readOnly,
		status: statusMessage,
		statusTitle: `Polls: ${ polls }, version ${ version }`,
		location: post
			? `${ siteUrl.replace( /^https?:\/\//, '' ) } · post ${ post.post_id }`
			: undefined,
		isError: !! error,
		notices: Object.values( persistentErrors ).filter( ( message ): message is string =>
			Boolean( message )
		),
		isFullscreen,
		height,
		onChange: onEditorChange,
		changes: readOnly
			? []
			: placeChanges( changes.filter( ( change ) => ! decided.has( change.change_id ) ) ),
		accepted: readOnly ? undefined : accepted,
		onDecide: decide,
		isSaving: savingPost,
		onSave: () => savePost(),
		mergeConflict: !! mergeConflict,
		onMergeConflict: resolveMergeConflict,
		conflict: conflict === dismissedConflict ? undefined : conflict,
		onConflict: resolveConflict,
		canMessage: !! post && canSendMessage(),
		onPrompt: sendPrompt,
		onAsk: ask,
		onSelect: reportSelection,

		isCovered: loading,
	} );
}

function placeChanges( list: AgentChange[] ) {
	const blocks = list.length ? splitBlocks( local.content ) : [];
	return list.map( ( change ) => {
		const found =
			change.block_index === null ? -1 : blocks.indexOf( splitBlocks( change.after )[ 0 ] );
		return found < 0 || found + 1 === change.block_index
			? change
			: { ...change, block_index: found + 1 };
	} );
}

function showStatus( message = '' ) {
	statusMessage = message;
	render();
}

function showPersistentError( key: keyof typeof persistentErrors, message?: string ) {
	persistentErrors[ key ] = message;
	render();
}

const errorMessage = ( e: unknown ) => ( e instanceof Error ? e.message : String( e ) );

const resultText = ( result: ToolResult ) =>
	result.content?.map( ( item ) => ( item.type === 'text' ? item.text : '' ) ).join( ' ' ) ||
	'The tool failed';

function resultData( result: ToolResult ): Record< string, unknown > | undefined {
	if ( result.structuredContent && typeof result.structuredContent === 'object' ) {
		return result.structuredContent as Record< string, unknown >;
	}
	const first = result.content?.[ 0 ];
	if ( first?.type !== 'text' ) {
		return undefined;
	}
	try {
		const data = JSON.parse( first.text );
		return data && typeof data === 'object' ? data : undefined;
	} catch {
		return undefined;
	}
}

const isHostToolError = ( e: unknown ) => /IPC not available/i.test( errorMessage( e ) );

async function callTool< T >(
	name: string,
	args: Record< string, unknown > = {},
	timeout?: number
) {
	let result: ToolResult;
	try {
		result = await app.callServerTool(
			{ name, arguments: { ...post, ...args } },
			timeout ? { timeout } : undefined
		);
	} catch ( e ) {
		if ( isHostToolError( e ) && ! noServerTools ) {
			noServerTools = true;
			clearTimeout( timer );
			timer = undefined;
			clearTimeout( saveTimer );
			persistentErrors.config = undefined;
			showPersistentError(
				'host',
				'This host can’t call tools from the panel, so site styles, live updates and saving are off.'
			);
		}
		throw e;
	}
	if ( result.isError ) {
		throw new Error( resultText( result ) );
	}
	const data = resultData( result );
	if ( ! data ) {
		throw new Error( 'The tool returned no data' );
	}
	return data as T;
}

const normalize = ( content: string ) => joinBlocks( splitBlocks( content ) );
const isDirty = () => titleChanged || local.content !== base.content || hasDecisions( decisions );

function showInEditor( next: Post ) {
	local = next;
	editorPost = {
		...next,
		id: `${ post?.wpcom_site }:${ post?.post_id }`,
		revision: ( editorPost?.revision ?? 0 ) + 1,
	};
	flushSync( render );
}

function onEditorChange( next: Post ) {
	if ( next.title !== local.title ) {
		titleChanged = true;
	}
	local = next;
	scheduleSave();
	if ( changes.length ) {
		render();
	}
}

function scheduleSave() {
	clearTimeout( saveTimer );
	saveTimer = undefined;
	if ( isDirty() && ! mergeConflict && ! noServerTools && ! stopped ) {
		saveTimer = setTimeout( save, SAVE_DELAY );
	}
}

async function save() {
	saveTimer = undefined;
	if ( saving ) {
		saveQueued = true;
		return;
	}
	if ( ! isDirty() || mergeConflict || noServerTools || stopped || ! post ) {
		return;
	}
	saving = true;
	saveStarts++;
	let ended = () => {};
	saveEnded = new Promise( ( resolve ) => ( ended = resolve ) );
	const current = opens;
	let sendTitle: boolean | undefined;
	let sentDecisions: Decisions | undefined;
	let taken = false;
	error = '';
	showStatus( 'Saving…' );
	try {
		for ( let attempt = 0; ; attempt++ ) {
			const sent = local;
			sendTitle = titleChanged;
			titleChanged = false;
			const prior = unconfirmed;
			unconfirmed = sent;
			sentDecisions = decisions;
			decisions = noDecisions();
			lastUpdate = callTool< UpdateResult >( 'wpcom-post-editor-update', {
				base_version: version,
				...( sent.content !== base.content && { content: sent.content } ),
				...( sendTitle && { title: sent.title } ),
				...decisionArgs( sentDecisions ),
			} );
			const result = await lastUpdate;
			if ( current !== opens || stopped ) {
				return;
			}
			if ( ! result.conflict ) {
				base = { title: sendTitle ? sent.title : base.title, content: sent.content };
				unconfirmed = undefined;
				if ( ! hasDecisions( sentDecisions ) ) {
					version = result.version;
					break;
				}
				const undone = [ ...sentDecisions.reject, ...sentDecisions.undo ];
				sentDecisions = undefined;
				sendTitle = false;
				taken = true;
				const state = await callTool< StateResult >( 'wpcom-post-editor-state', {
					since_version: version,
				} );
				if ( current !== opens || stopped ) {
					return;
				}
				receiveState( state );
				reportUnreverted( undone );
				render();
				break;
			}
			restoreDecisions( sentDecisions );
			sentDecisions = undefined;
			unconfirmed = prior;
			titleChanged ||= !! sendTitle;
			sendTitle = false;
			if ( attempt >= SAVE_RETRIES ) {
				throw new Error( 'the post keeps changing on the server.' );
			}
			const state = await callTool< StateResult >( 'wpcom-post-editor-state', {
				since_version: version,
			} );
			if ( current !== opens || stopped ) {
				return;
			}
			receiveState( state );
			render();
			clearTimeout( saveTimer );
			saveTimer = undefined;
			if ( mergeConflict ) {
				return;
			}
			if ( ! isDirty() ) {
				break;
			}
		}
		if ( statusMessage === 'Saving…' ) {
			showStatus( 'Saved' );
		}
	} catch ( e ) {
		if ( current !== opens ) {
			return;
		}
		titleChanged ||= !! sendTitle;
		restoreDecisions( sentDecisions );
		if ( ! noServerTools && ! stopped ) {
			error = errorMessage( e );
			if ( taken ) {
				showStatus( `Saved decision, refreshing… (${ error })` );
				clearTimeout( timer );
				timer = undefined;
				pollDelay = POLL_INTERVAL;
				if ( ! polling ) {
					timer = setTimeout( poll, 0 );
				}
			} else {
				showStatus( `Couldn’t save: ${ error }` );
			}
		}
	} finally {
		saving = false;
		ended();
		if ( statusMessage === 'Saving…' ) {
			showStatus();
		}
		if ( saveQueued ) {
			saveQueued = false;
			save();
		}
	}
}

function flushSave() {
	if ( saving && ( saveTimer || saveQueued ) ) {
		const args = {
			...post,
			content: local.content,
			...( titleChanged && { title: local.title } ),
			...decisionArgs( decisions ),
		};
		lastUpdate
			?.then(
				( result ) =>
					! result.conflict &&
					callTool( 'wpcom-post-editor-update', { ...args, base_version: result.version } )
			)
			.catch( () => {} );
	} else if ( saveTimer ) {
		clearTimeout( saveTimer );
		save();
	}
}

function applyRemote( state: StateResult ) {
	const remote = {
		title: state.title ?? base.title,
		content: state.content === undefined ? base.content : normalize( state.content ),
	};
	if ( remote.title === base.title && remote.content === base.content ) {
		if ( mergeConflict ) {
			mergeConflict = undefined;
			scheduleSave();
		}
		return;
	}
	const merged = mergePost(
		{ title: base.title, blocks: splitBlocks( base.content ) },
		{ title: local.title, blocks: splitBlocks( local.content ) },
		{ title: remote.title, blocks: splitBlocks( remote.content ) },
		unconfirmed && { title: unconfirmed.title, blocks: splitBlocks( unconfirmed.content ) }
	);
	if ( merged.conflict ) {
		mergeConflict = remote;
		clearTimeout( saveTimer );
		saveTimer = undefined;
		return;
	}
	mergeConflict = undefined;
	const next = { title: merged.title, content: joinBlocks( merged.blocks ) };
	base = remote;
	unconfirmed = undefined;
	titleChanged = next.title !== remote.title;
	if ( next.title !== local.title || next.content !== local.content ) {
		showInEditor( next );
	}
	scheduleSave();
}

function resolveMergeConflict( keepLocal: boolean ) {
	if ( ! mergeConflict ) {
		return;
	}
	base = mergeConflict;
	mergeConflict = undefined;
	unconfirmed = undefined;
	if ( ! keepLocal ) {
		showInEditor( base );
	}
	titleChanged = local.title !== base.title;
	scheduleSave();
	render();
}

function restoreDecisions( sent?: Decisions ) {
	if ( sent ) {
		( Object.keys( sent ) as ( keyof Decisions )[] ).forEach( ( decision ) =>
			decisions[ decision ].unshift( ...sent[ decision ] )
		);
	}
}

function clearAccepted() {
	clearTimeout( accepted?.timer );
	accepted = undefined;
}

function decide( decision: Decision, ids: string[] ) {
	const unsent = decision === 'undo' ? ids.filter( ( id ) => decisions.accept.includes( id ) ) : [];
	decisions.accept = decisions.accept.filter( ( id ) => ! unsent.includes( id ) );
	decisions.reject.push( ...unsent );
	decisions[ decision ].push( ...ids.filter( ( id ) => ! unsent.includes( id ) ) );
	ids.forEach( ( id ) => decided.add( id ) );
	if ( decision !== 'reject' ) {
		clearAccepted();
	}
	if ( decision === 'accept' ) {
		const one = changes.find( ( change ) => change.change_id === ids[ 0 ] );
		accepted = {
			ids,
			label: ids.length === 1 && one ? changeLabel( one ) : `${ ids.length } changes`,
			timer: setTimeout( () => {
				accepted = undefined;
				render();
			}, UNDO_TIME ),
		};
	}
	render();
	clearTimeout( saveTimer );
	save();
}

function reportUnreverted( ids: string[] ) {
	const blocks = splitBlocks( local.content );
	const kept = ids
		.map( ( id ) => seenChanges.get( id ) )
		.find( ( change ) => change?.after && blocks.includes( splitBlocks( change.after )[ 0 ] ) );
	if ( kept && kept.block_index !== null ) {
		statusMessage = `Couldn’t reject ${ changeLabel( kept ) }: it changed since`;
	}
}

function receiveChanges( list: StateResult[ 'changes' ] = [] ) {
	changes = list.filter( ( change ) => ( change.status ?? 'pending' ) === 'pending' );
	const fresh = changes.filter( ( change ) => ! seenChanges.has( change.change_id ) );
	if ( ! fresh.length ) {
		return;
	}
	fresh.forEach( ( change ) => seenChanges.set( change.change_id, change ) );
	clearAccepted();
	statusMessage =
		fresh.length === 1
			? `The assistant changed ${ changeLabel( fresh[ 0 ] ) }`
			: `The assistant made ${ fresh.length } changes`;
}

function receiveConflict( next?: Conflict ) {
	conflict = next?.remote_modified;
}

function receiveState( state: StateResult ) {
	receiveConflict( state.conflict );
	if ( state.version > version ) {
		version = state.version;
		if ( state.changed ) {
			receiveChanges( state.changes );

			applyRemote( state );
		}
	}
}

async function flushUpdates() {
	for ( let i = 0; i < 5 && ( saving || saveTimer || saveQueued || isDirty() ); i++ ) {
		if ( saving ) {
			await saveEnded;
			continue;
		}
		clearTimeout( saveTimer );
		saveTimer = undefined;
		await save();
	}
}

const saveError = ( message: string ) => {
	if ( statusMessage === 'Saving to WordPress.com…' ) {
		statusMessage = '';
	}
	showPersistentError( 'save', `Couldn’t save to WordPress.com: ${ message }` );
};

async function savePost( extra: { overwrite?: boolean; overwrite_stamp?: string } = {} ) {
	if ( savingPost || mergeConflict || ! post || noServerTools || stopped ) {
		return;
	}
	savingPost = true;
	persistentErrors.save = undefined;
	const current = opens;
	render();
	try {
		for ( let attempt = 0; ; attempt++ ) {
			await flushUpdates();
			if ( current !== opens ) {
				return;
			}
			if ( isDirty() ) {
				throw new Error( 'your latest changes didn’t reach the server.' );
			}
			error = '';
			showStatus( 'Saving to WordPress.com…' );
			const result = await callTool< SaveResult >( 'wpcom-post-editor-save', {
				base_version: version,
				...extra,
			} );
			if ( current !== opens ) {
				return;
			}
			if ( result.saved ) {
				if ( extra.overwrite ) {
					dismissedConflict = conflict;
				}
				conflict = undefined;
				showStatus( 'Saved to WordPress.com' );
				return;
			}
			if ( result.conflict ) {
				conflict = result.conflict.remote_modified;
				dismissedConflict = undefined;
				showStatus();
				return;
			}
			if ( result.pending_changes ) {
				showStatus( 'Accept or reject the agent’s changes before saving.' );
				return;
			}
			if ( ! result.stale || attempt >= 1 ) {
				throw new Error(
					result.stale ? 'the post keeps changing.' : 'WordPress.com didn’t take it.'
				);
			}
			const state = await callTool< StateResult >( 'wpcom-post-editor-state', {
				since_version: version,
			} );
			if ( current !== opens ) {
				return;
			}
			receiveState( state );
			render();
		}
	} catch ( e ) {
		if ( current === opens && ! noServerTools ) {
			saveError( errorMessage( e ) );
		}
	} finally {
		savingPost = false;
		render();
	}
}

function resolveConflict( choice: 'keep' | 'dismiss' ) {
	if ( choice === 'dismiss' ) {
		dismissedConflict = conflict;
		render();
		return;
	}
	savePost( { overwrite: true, overwrite_stamp: conflict } );
}

const myPost = () => `site ${ post?.wpcom_site }, post ${ post?.post_id }`;

function hasFollowUp() {
	return typeof window.openai?.sendFollowUpMessage === 'function';
}

function canSendMessage() {
	return hasFollowUp() || !! app.getHostCapabilities()?.message;
}

async function sendMessage( text: string, sent: string ) {
	await flushUpdates();
	if ( isDirty() ) {
		error = 'dirty';
		showStatus( 'Couldn’t send: your latest changes haven’t reached the server yet.' );
		return;
	}
	try {
		let refused = false;
		if ( hasFollowUp() ) {
			await window.openai?.sendFollowUpMessage?.( { prompt: text } );
		} else {
			const result = await app.sendMessage( { role: 'user', content: [ { type: 'text', text } ] } );
			refused = !! result.isError;
		}
		if ( refused ) {
			error = 'refused';
			showStatus(
				'The host didn’t send the message. If it asks you to allow messages from this app, allow them and try again.'
			);
			return;
		}
		error = '';
		showStatus(
			! hasFollowUp() && /claude/i.test( app.getHostVersion()?.name ?? '' )
				? 'Your message is in the chat box. Press Send to ask.'
				: sent
		);
	} catch ( e ) {
		error = errorMessage( e );
		showStatus( `Couldn’t send the message: ${ error }` );
	}
}

function sendPrompt( prompt: Prompt ) {
	const [ label, text ] = PROMPTS[ prompt ];
	sendMessage( text( myPost() ), `Asked: ${ label }` );
}

function ask( question: string, selection: TextSelection ) {
	sendMessage(
		`${ question }\n\nThis is about this text in block ${
			selection.block
		} of my post (${ myPost() }):\n${ quoted(
			selection.text
		) }\n\nUse the wpcom-post-editor tools, not the browser or wp-admin.`,
		'Asked about the selection'
	);
}

function reportSelection( selection?: EditorSelection ) {
	if ( ! app.getHostCapabilities()?.updateModelContext || ! post || stopped || noServerTools ) {
		return;
	}
	const text = selectionContext( selection, myPost() );
	if ( text === lastContext ) {
		return;
	}
	lastContext = text;
	app
		.updateModelContext( { content: text ? [ { type: 'text', text } ] : [] } )
		.catch( () => ( lastContext = undefined ) );
}

function schedule() {
	if ( ! timer && ! polling && ! stopped && ! noServerTools && post && ! document.hidden ) {
		timer = setTimeout( poll, pollDelay );
	}
}

async function poll() {
	timer = undefined;
	polling = true;
	const current = opens;
	const starts = saveStarts;
	try {
		if ( ! changesLoaded ) {
			await loadChanges( current );
		}
		const state = await callTool< StateResult >( 'wpcom-post-editor-state', {
			since_version: version,
		} );
		pollDelay = POLL_INTERVAL;
		if ( current !== opens || stopped || saving || starts !== saveStarts ) {
			return;
		}
		polls++;
		receiveState( state );
		if ( ! saveTimer ) {
			scheduleSave();
		}
		if ( /^(Poll failed|Couldn’t save:|Saved decision, refreshing)/.test( statusMessage ) ) {
			error = '';
			statusMessage = '';
		}
		render();
	} catch ( e ) {
		if ( current !== opens || stopped || noServerTools ) {
			return;
		}
		pollDelay = Math.min( pollDelay * 2, MAX_POLL_INTERVAL );
		error = errorMessage( e );
		showStatus( `Poll failed: ${ error }` );
	} finally {
		polling = false;
		schedule();
	}
}

document.addEventListener( 'visibilitychange', () => {
	if ( document.hidden ) {
		clearTimeout( timer );
		timer = undefined;
	} else {
		schedule();
	}
} );

function stopPolling( message: string ) {
	flushSave();
	stopped = true;
	clearTimeout( timer );
	timer = undefined;
	clearTimeout( saveTimer );
	channel?.close();
	channel = undefined;
	error = '';
	showStatus( message );
}

function claimPost( site: string, postId: number ) {
	channel?.close();
	channel = undefined;
	if ( typeof BroadcastChannel === 'undefined' ) {
		return;
	}
	const openedAt = Date.now();
	try {
		channel = new BroadcastChannel( `mcp-post-editor:${ site }:${ postId }` );
	} catch {
		return;
	}
	channel.onmessage = ( { data } ) => {
		if (
			data?.id !== panelId &&
			( data?.at > openedAt || ( data?.at === openedAt && data.id > panelId ) )
		) {
			stopPolling( 'A newer panel is showing this post.' );
		}
	};
	channel.postMessage( { id: panelId, at: openedAt } );
}

async function loadConfig( current: number ) {
	for ( let attempt = 1; ; attempt++ ) {
		try {
			return await callTool< ConfigResult >( 'wpcom-post-editor-config', {}, CONFIG_TIMEOUT );
		} catch ( e ) {
			if ( attempt >= CONFIG_ATTEMPTS || current !== opens || noServerTools ) {
				throw e;
			}
			await new Promise( ( resolve ) => setTimeout( resolve, attempt * 1000 ) );
		}
	}
}

async function loadChanges( current: number ) {
	const state = await callTool< StateResult >( 'wpcom-post-editor-state', { since_version: 0 } );
	if ( current === opens && ! stopped ) {
		changesLoaded = true;
		receiveChanges( state.changes );

		receiveConflict( state.conflict );
		render();
	}
}

let stylesSite: string | undefined;
async function open( result: OpenResult ) {
	if ( stopped ) {
		return;
	}
	const next = { wpcom_site: String( result.site.id ), post_id: result.post.id };
	const samePost = next.wpcom_site === post?.wpcom_site && next.post_id === post.post_id;
	if ( samePost && result.resumed ) {
		if ( ! saving && result.version >= version ) {
			version = result.version;
			receiveConflict( result.conflict );
			applyRemote( { version, changed: true, title: result.post.title, content: result.content } );
			changesLoaded = false;
			schedule();
			render();
		}
		return;
	}
	if ( ! samePost ) {
		flushSave();
	}
	mergeConflict = undefined;
	const current = ++opens;
	if ( ! stylesReady && ! stylesTimer ) {
		stylesTimer = setTimeout( revealStyles, STYLES_WAIT );
	}
	post = next;
	siteUrl = result.site.url;
	postUrl = result.post.link || siteUrl;
	version = result.version;
	error = '';
	clearTimeout( saveTimer );
	saveQueued = false;
	titleChanged = false;
	unconfirmed = undefined;
	changes = [];
	decisions = noDecisions();
	decided.clear();
	seenChanges.clear();
	clearAccepted();
	conflict = result.conflict?.remote_modified;
	dismissedConflict = undefined;
	persistentErrors.save = undefined;
	base = { title: result.post.title, content: normalize( result.content ) };
	showInEditor( base );
	persistentErrors.open = undefined;
	showStatus();
	claimPost( post.wpcom_site, post.post_id );
	changesLoaded = false;
	clearTimeout( timer );
	timer = undefined;
	pollDelay = POLL_INTERVAL;
	schedule();
	if ( ! noServerTools ) {
		loadChanges( current ).catch( () => {} );
	}
	if ( stylesSite === post.wpcom_site || noServerTools ) {
		revealStyles();
		return;
	}
	styles = [];
	try {
		const config = await loadConfig( current );
		if ( current === opens ) {
			stylesSite = post.wpcom_site;
			const applied = applySiteStyles( config );
			styles = config.styles?.filter( ( style ) => style.css ) ?? [];
			persistentErrors.config = undefined;
			flushSync( render );
			await applied;
		}
	} catch ( e ) {
		if ( current === opens && ! noServerTools ) {
			persistentErrors.config = `Couldn’t load the site’s styles: ${ errorMessage( e ) }`;
		}
	}
	if ( current === opens ) {
		revealStyles();
	}
}

function openFailed( message: string ) {
	if ( post ) {
		showPersistentError( 'open', `Couldn’t open the post: ${ message }` );
		return;
	}
	error = message;
	showStatus( `Couldn’t open the post: ${ message }` );
}

let lastResult = '';

app.addEventListener( 'toolresult', ( result ) => {
	if ( result.isError ) {
		openFailed( resultText( result ) );
		return;
	}
	const next = resultData( result ) as Partial< OpenResult > | undefined;
	if ( next?.site && next.post ) {
		const key = `${ next.site.id }:${ next.post.id }:${ next.version }`;
		if ( key === lastResult ) {
			return;
		}
		lastResult = key;
		open( next as OpenResult );
	} else {
		openFailed( 'The tool result has no post.' );
	}
} );
app.addEventListener( 'hostcontextchanged', ( context ) => {
	hostContext = { ...hostContext, ...context };
	render();
} );
app.onteardown = () => {
	flushSave();
	stopped = true;
	clearTimeout( timer );
	clearTimeout( saveTimer );
	channel?.close();
	return {};
};

function openLinkThroughHost( event: MouseEvent ) {
	if ( event.button > 1 ) {
		return;
	}
	const link = event.target instanceof Element ? event.target.closest( 'a, area' ) : null;
	if ( ! link ) {
		return;
	}
	event.preventDefault();
	if ( link.closest( '.rich-text' ) ) {
		return;
	}
	const href =
		link.getAttribute( 'href' ) ?? link.getAttributeNS( 'http://www.w3.org/1999/xlink', 'href' );
	if ( href === null ) {
		return;
	}
	if ( href.startsWith( '#' ) ) {
		let fragment = href.slice( 1 );
		try {
			fragment = decodeURIComponent( fragment );
		} catch {}
		const id = CSS.escape( fragment );
		if ( id ) {
			document
				.querySelector( '.editor-styles-wrapper' )
				?.querySelector( `[id="${ id }"], a[name="${ id }"]` )
				?.scrollIntoView();
		}
		return;
	}
	let url: URL;
	try {
		url = new URL( href.startsWith( '//' ) ? `https:${ href }` : href, postUrl );
	} catch {
		return;
	}
	if ( ! LINK_PROTOCOLS.includes( url.protocol ) ) {
		return;
	}
	const linkFailed = ( message: string ) => {
		error = message;
		showStatus( `Couldn’t open the link: ${ message }` );
	};
	app.openLink( { url: url.href } ).then(
		( { isError } ) => isError && linkFailed( 'The host declined it.' ),
		( e ) => linkFailed( errorMessage( e ) )
	);
}
document.addEventListener( 'click', openLinkThroughHost );
document.addEventListener( 'auxclick', openLinkThroughHost );

showStatus( 'Connecting to the host…' );
app.connect().then(
	() => {
		connected = true;
		hostContext = app.getHostContext() ?? {};
		if ( ! post && ! error ) {
			statusMessage = 'Connected. Waiting for the post…';
		}
		render();
	},
	( e ) => {
		error = errorMessage( e );
		showStatus( `Couldn’t connect to the host: ${ error }` );
	}
);
