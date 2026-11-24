import { App } from '@modelcontextprotocol/ext-apps/app-with-deps';
import { createElement, createRoot } from '@wordpress/element';
import DOMPurify from 'dompurify';
import { Loader } from './editor/loader';
import { applySiteStyles, type SiteStyle } from './site-styles';
import './style.scss';

type ToolResult = Awaited< ReturnType< App[ 'callServerTool' ] > >;
type OpenResult = {
	site: { id: number; url: string };
	post: { id: number; title: string; link?: string | false };
	content: string;
	version: number;
};
type StateResult = { version: number; changed: boolean; title?: string; content?: string };
type ConfigResult = {
	styles?: SiteStyle[];
	assets_styles?: string;
	font_faces_html?: string;
};

const STYLES_WAIT = 4000;
const CONFIG_ATTEMPTS = 3;
const CONFIG_TIMEOUT = 10000;
const LINK_PROTOCOLS = [ 'http:', 'https:', 'mailto:' ];
const PURIFY_CONFIG = {
	FORBID_TAGS: [ 'iframe', 'object', 'embed', 'form', 'base', 'meta', 'style', 'script', 'link' ],
	ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
};

const root =
	document.getElementById( 'mcp-post-editor' ) ??
	document.body.appendChild(
		Object.assign( document.createElement( 'div' ), { id: 'mcp-post-editor' } )
	);
const loaderMount = document.createElement( 'div' );
root.replaceChildren( loaderMount );
const loader = createRoot( loaderMount );
const preview = root.appendChild( document.createElement( 'div' ) );
preview.hidden = true;
preview.innerHTML = `
	<p class="mcp-post-editor__status" role="status"></p>
	<p class="mcp-post-editor__error" role="alert" hidden></p>
	<div class="editor-styles-wrapper">
		<div class="is-layout-constrained has-global-padding">
			<h1 class="wp-block-post-title editor-post-title"></h1>
		</div>
		<div class="is-root-container is-layout-constrained has-global-padding wp-block-post-content"></div>
	</div>
`;
const status = root.querySelector( '.mcp-post-editor__status' ) as HTMLElement;
const errorNotice = root.querySelector( '.mcp-post-editor__error' ) as HTMLElement;
const title = root.querySelector( '.wp-block-post-title' ) as HTMLElement;
const content = root.querySelector( '.is-root-container' ) as HTMLElement;

const app = new App( { name: 'wpcom-post-editor', version: '0.0.1' } );
let post: { wpcom_site: string; post_id: number } | undefined;
let siteUrl = '';
let postUrl = '';
let version = 0;
let error = '';
let connected = false;
let stylesReady = false;
let loaderVisible = true;
let stylesTimer: ReturnType< typeof setTimeout > | undefined;
let stopped = false;
let opens = 0;
let noServerTools = false;
const persistentErrors: { open?: string; config?: string; host?: string } = {};

function showStatus( message = '' ) {
	status.textContent = message;
	status.classList.toggle( 'is-error', !! error );
	if ( ! loaderVisible ) {
		return;
	}
	if ( error || ( connected && post && stylesReady ) ) {
		loaderVisible = false;
		preview.hidden = false;
		clearTimeout( stylesTimer );
		loader.unmount();
		loaderMount.remove();
		return;
	}
	loader.render(
		createElement( Loader, { status: post ? 'Loading the site’s styles…' : message } )
	);
}

function showPersistentError( key: keyof typeof persistentErrors, message?: string ) {
	persistentErrors[ key ] = message;
	const messages = Object.values( persistentErrors ).filter( Boolean );
	errorNotice.textContent = messages.join( '\n' );
	errorNotice.hidden = ! messages.length;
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

function render( next: { title?: string; content?: string } ) {
	if ( next.title !== undefined ) {
		title.textContent = next.title;
	}
	if ( next.content !== undefined ) {
		const template = document.createElement( 'template' );
		const preview = next.content.replace(
			/<!--\s*wp:([a-z0-9/-]+)(?:(?!-->)[\s\S])*?\/\s*-->/g,
			'<p>Block preview unavailable ($1)</p>'
		);
		template.innerHTML = DOMPurify.sanitize( preview, PURIFY_CONFIG );
		content.replaceChildren( template.content );
	}
}

const isHostToolError = ( e: unknown ) => /IPC not available/i.test( errorMessage( e ) );

async function callTool< T >( name: string, timeout?: number ) {
	let result: ToolResult;
	try {
		result = await app.callServerTool(
			{
				name,
				arguments: name === 'wpcom-post-editor-state' ? { ...post, since_version: version } : post,
			},
			timeout ? { timeout } : undefined
		);
	} catch ( e ) {
		if ( isHostToolError( e ) && ! noServerTools ) {
			noServerTools = true;
			showPersistentError( 'config' );
			showPersistentError(
				'host',
				'This host can’t call tools from the panel, so it shows the post without site styles.'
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

async function loadConfig( current: number ) {
	for ( let attempt = 1; ; attempt++ ) {
		try {
			return await callTool< ConfigResult >( 'wpcom-post-editor-config', CONFIG_TIMEOUT );
		} catch ( e ) {
			if ( attempt >= CONFIG_ATTEMPTS || current !== opens || noServerTools ) {
				throw e;
			}
			await new Promise( ( resolve ) => setTimeout( resolve, attempt * 1000 ) );
		}
	}
}

let stylesLoaded = false;
async function open( result: OpenResult ) {
	if ( stopped ) {
		return;
	}
	const current = ++opens;
	post = { wpcom_site: String( result.site.id ), post_id: result.post.id };
	siteUrl = result.site.url;
	postUrl = result.post.link || siteUrl;
	version = result.version;
	error = '';
	showPersistentError( 'open' );
	render( { title: result.post.title, content: result.content } );
	showStatus();
	if ( stylesLoaded || noServerTools ) {
		stylesReady = true;
		showStatus();
		return;
	}
	clearTimeout( stylesTimer );
	stylesTimer = setTimeout( () => {
		stylesReady = true;
		showStatus();
	}, STYLES_WAIT );
	try {
		const state = await callTool< StateResult >( 'wpcom-post-editor-state' );
		if ( current !== opens || stopped ) {
			return;
		}
		if ( state.changed ) {
			render( state );
		}
	} catch ( e ) {
		if ( current === opens && ! noServerTools ) {
			showPersistentError( 'open', `Couldn’t refresh the post: ${ errorMessage( e ) }` );
		}
	}
	try {
		if ( noServerTools || current !== opens || stopped ) {
			return;
		}
		const config = await loadConfig( current );
		if ( current === opens ) {
			stylesLoaded = true;
			await applySiteStyles( config );
			if ( current === opens ) {
				showPersistentError( 'config' );
			}
		}
	} catch ( e ) {
		if ( current === opens && ! noServerTools ) {
			showPersistentError( 'config', `Couldn’t load the site’s styles: ${ errorMessage( e ) }` );
		}
	} finally {
		if ( current === opens && ! stopped ) {
			stylesReady = true;
			showStatus();
		}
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

app.addEventListener( 'toolresult', ( result ) => {
	if ( result.isError ) {
		openFailed( resultText( result ) );
		return;
	}
	const next = resultData( result ) as Partial< OpenResult > | undefined;
	if ( next?.site && next.post ) {
		open( next as OpenResult );
	} else {
		openFailed( 'The tool result has no post.' );
	}
} );
app.onteardown = () => {
	stopped = true;
	clearTimeout( stylesTimer );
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
			content.querySelector( `[id="${ id }"], a[name="${ id }"]` )?.scrollIntoView();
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
content.addEventListener( 'click', openLinkThroughHost );
content.addEventListener( 'auxclick', openLinkThroughHost );

showStatus( 'Connecting to the host…' );
app.connect().then(
	() => {
		connected = true;
		showStatus( ! post && ! error ? 'Connected. Waiting for the post…' : undefined );
	},
	( e ) => {
		error = errorMessage( e );
		showStatus( `Couldn’t connect to the host: ${ error }` );
	}
);
