/** @vitest-environment jsdom */
import { type Mock, vi } from 'vitest';
import { preparePreviewDocument } from '../stream/html-preview-document';
import { HTML_PREVIEW_RUNTIME } from '../stream/html-preview-runtime';

type TestPort = {
	onmessage: ( ( event: MessageEvent ) => void ) | null;
	postMessage: Mock;
	start: Mock;
	close: Mock;
};

const channel = 'private-channel';
let port: TestPort;
let roots: ShadowRoot[];
let restoreScript: PropertyDescriptor | undefined;
let previousMatchMedia: typeof window.matchMedia;
let previousObserver: typeof ResizeObserver;
let previousReplaceSync: PropertyDescriptor | undefined;

beforeEach( () => {
	vi.useFakeTimers();
	roots = [];
	port = { onmessage: null, postMessage: vi.fn(), start: vi.fn(), close: vi.fn() };
	const script = document.createElement( 'script' );
	script.dataset.channel = channel;
	script.dataset.parentOrigin = window.location.origin;
	restoreScript = Object.getOwnPropertyDescriptor( document, 'currentScript' );
	Object.defineProperty( document, 'currentScript', { configurable: true, value: script } );
	previousMatchMedia = window.matchMedia;
	window.matchMedia = vi.fn().mockReturnValue( { matches: true, addEventListener: vi.fn() } );
	previousReplaceSync = Object.getOwnPropertyDescriptor( CSSStyleSheet.prototype, 'replaceSync' );
	Object.defineProperty( CSSStyleSheet.prototype, 'replaceSync', {
		configurable: true,
		value: () => {},
	} );
	previousObserver = global.ResizeObserver;
	global.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
	const attach = Element.prototype.attachShadow;
	vi.spyOn( Element.prototype, 'attachShadow' ).mockImplementation( function (
		this: Element,
		options: ShadowRootInit
	) {
		const root = attach.call( this, options );
		roots.push( root );
		return root;
	} );
	window.eval( HTML_PREVIEW_RUNTIME );
} );

afterEach( () => {
	window.dispatchEvent( new Event( 'pagehide' ) );
	vi.restoreAllMocks();
	vi.useRealTimers();
	window.matchMedia = previousMatchMedia;
	global.ResizeObserver = previousObserver;
	if ( previousReplaceSync ) {
		Object.defineProperty( CSSStyleSheet.prototype, 'replaceSync', previousReplaceSync );
	} else {
		Reflect.deleteProperty( CSSStyleSheet.prototype, 'replaceSync' );
	}
	if ( restoreScript ) {
		Object.defineProperty( document, 'currentScript', restoreScript );
	} else {
		Reflect.deleteProperty( document, 'currentScript' );
	}
	document.body.replaceChildren();
} );

function connect( source = window.parent, key = channel, origin = window.location.origin ) {
	window.dispatchEvent(
		new MessageEvent( 'message', {
			source,
			origin,
			data: { v: 1, channel: key, type: 'connect' },
			ports: [ port as unknown as MessagePort ],
		} )
	);
}

function send( data: Record< string, unknown > ) {
	port.onmessage?.( new MessageEvent( 'message', { data: { v: 1, channel, ...data } } ) );
}

function render( revision: number, content: string, epoch = '1:1', ready = false ) {
	const prepared = preparePreviewDocument( content )!;
	send( {
		type: 'render',
		route: '/',
		title: 'Home',
		epoch,
		revision,
		ready,
		html: prepared.html,
	} );
}

const first =
	'<main class="site"><section id="welcome"><h1>A meaningful first homepage</h1><p>Real generated content, available before images or later sections.</p></section></main>';

it( 'binds its one private port only to the parent, origin and current channel', () => {
	connect( window.parent, 'wrong-channel' );
	connect( window.parent, channel, 'https://other.example' );
	connect( {} as Window );
	expect( port.postMessage ).not.toHaveBeenCalled();
	connect();
	expect( port.postMessage ).toHaveBeenCalledTimes( 1 );
	expect( port.postMessage ).toHaveBeenCalledWith( { v: 1, channel, type: 'ready' } );
	connect();
	expect( port.postMessage ).toHaveBeenCalledTimes( 1 );
} );

it( 'renders an inactive homepage and reports readiness without an animation frame', () => {
	connect();
	render( 1, first );
	expect( roots ).toHaveLength( 1 );
	expect( roots[ 0 ].host.shadowRoot ).toBeNull();
	expect( roots[ 0 ].querySelector( '#welcome' ) ).not.toBeNull();
	expect( port.postMessage ).toHaveBeenCalledWith( {
		v: 1,
		channel,
		type: 'status',
		homeReady: true,
	} );
} );

it( 'preserves existing sections when shared chrome arrives, and rejects stale revisions and epochs', () => {
	connect();
	render( 1, first );
	const hero = roots[ 0 ].querySelector( '#welcome' );
	render(
		2,
		'<header><p>Late shared chrome</p></header>' +
			first.replace(
				'</main>',
				'<section id="details"><h2>More content</h2><p>A second real section.</p></section></main>'
			)
	);
	expect( roots[ 0 ].querySelector( '#welcome' ) ).toBe( hero );
	expect( roots[ 0 ].querySelector( '#details' ) ).not.toBeNull();
	render( 1, first );
	expect( roots[ 0 ].querySelector( '#details' ) ).not.toBeNull();
	render( 3, first, '1:2' );
	expect( roots ).toHaveLength( 2 );
	render( 4, first, '1:1' );
	expect( roots ).toHaveLength( 2 );
} );

it( 'updates a starter’s page in place when the finishing phase sends it again', () => {
	connect();
	send( { type: 'config', active: false, generating: true, complete: false, starter: true } );
	render( 3, first, '1:0', true );
	const section = roots[ 0 ].querySelector( '#welcome' );
	render( 1, first.replace( 'Real generated', 'Finished' ), '1:1', true );
	expect( roots ).toHaveLength( 1 );
	expect( roots[ 0 ].querySelector( '#welcome' ) ).toBe( section );
	expect( section?.textContent ).toContain( 'Finished content' );
	render( 4, first, '1:0', true );
	expect( section?.textContent ).toContain( 'Finished content' );
} );

it.each( [
	[ '1:1', '1:0' ],
	[ '1:0', '1:1' ],
] )(
	'shows a starter’s pages together when the homepage is at %s and another is at %s',
	( home, other ) => {
		connect();
		send( {
			type: 'config',
			active: false,
			generating: true,
			complete: false,
			starter: true,
		} );
		render( 1, first, home, true );
		send( {
			type: 'render',
			route: '/about/',
			title: 'About',
			epoch: other,
			revision: 1,
			ready: true,
			html: preparePreviewDocument( first )!.html,
		} );
		expect( document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ].hidden ).toBe( false );
	}
);

it( 'starts any other page over when the finishing phase sends it again', () => {
	connect();
	render( 3, first, '1:0' );
	render( 1, first.replace( 'Real generated', 'Finished' ), '1:1' );
	expect( roots ).toHaveLength( 2 );
} );

it( 'keeps an image slot in place as its asset becomes available, without replacing the section', () => {
	connect();
	const source = '/wp-content/themes/test/assets/bread.png';
	const html = first.replace(
		'</section>',
		`<img src="${ source }" width="400" height="300" alt="Bread"></section>`
	);
	render( 1, html );
	const section = roots[ 0 ].querySelector( '#welcome' );
	const image = roots[ 0 ].querySelector( 'img' )!;
	expect( image.hasAttribute( 'data-preview-pending' ) ).toBe( true );
	const prepared = preparePreviewDocument( html, {
		[ source ]: { id: 'a'.repeat( 64 ), mime_type: 'image/png', url: 'https://example.com/asset' },
	} )!;
	send( {
		type: 'render',
		route: '/',
		title: 'Home',
		epoch: '1:1',
		revision: 2,
		html: prepared.html,
	} );
	expect( roots[ 0 ].querySelector( '#welcome' ) ).toBe( section );
	expect( roots[ 0 ].querySelector( 'img' ) ).toBe( image );
	expect( image.hasAttribute( 'data-preview-pending' ) ).toBe( false );
	expect( image.getAttribute( 'data-preview-image' ) ).toBe( 'a'.repeat( 64 ) );
	expect( image.getAttribute( 'width' ) ).toBe( '400' );
	expect( image.getAttribute( 'height' ) ).toBe( '300' );
	expect( image.hasAttribute( 'src' ) ).toBe( false );
} );

const assetId = ( index: number ) => index.toString( 16 ).padStart( 64, '0' );

function asset( id: string, mimeType = 'font/woff2' ) {
	return { id, mimeType, bytes: new ArrayBuffer( 1 ) };
}

function sentOfType( type: string ) {
	return port.postMessage.mock.calls
		.map( ( [ message ] ) => message )
		.filter( ( message ) => message.type === type );
}

async function settle() {
	for ( let index = 0; index < 10; index++ ) {
		await Promise.resolve();
	}
}

function useMotion() {
	( window.matchMedia as Mock ).mock.results[ 0 ].value.matches = false;
}

describe( 'assets and completion', () => {
	let createObjectURL: PropertyDescriptor | undefined;
	let revokeObjectURL: PropertyDescriptor | undefined;

	beforeEach( () => {
		createObjectURL = Object.getOwnPropertyDescriptor( URL, 'createObjectURL' );
		revokeObjectURL = Object.getOwnPropertyDescriptor( URL, 'revokeObjectURL' );
		let next = 0;
		Object.defineProperty( URL, 'createObjectURL', {
			configurable: true,
			value: () => `blob:asset-${ next++ }`,
		} );
		Object.defineProperty( URL, 'revokeObjectURL', { configurable: true, value: () => {} } );
	} );

	afterEach( () => {
		window.dispatchEvent( new Event( 'pagehide' ) );
		for ( const [ name, descriptor ] of [
			[ 'createObjectURL', createObjectURL ],
			[ 'revokeObjectURL', revokeObjectURL ],
		] as const ) {
			if ( descriptor ) {
				Object.defineProperty( URL, name, descriptor );
			} else {
				Reflect.deleteProperty( URL, name );
			}
		}
	} );

	it( 'acknowledges assets it cannot hold and frees capacity when the roster changes', () => {
		connect();
		const ids = Array.from( { length: 97 }, ( _, index ) => assetId( index + 1 ) );
		send( {
			type: 'render',
			route: '/',
			title: 'Home',
			epoch: '1:1',
			revision: 1,
			html: `<main class="site"><section id="welcome"><h1>Assets</h1><p>${ ids.join( ' ' ) }</p></section></main>`,
		} );
		for ( const id of ids.slice( 0, 96 ) ) {
			send( { type: 'assets', assets: [ asset( id ) ] } );
		}
		expect( sentOfType( 'rejected' ) ).toHaveLength( 0 );
		send( { type: 'assets', assets: [ asset( ids[ 96 ] ) ] } );
		expect( sentOfType( 'rejected' ) ).toEqual( [
			expect.objectContaining( { ids: [ ids[ 96 ] ] } ),
		] );
		send( { type: 'assets', assets: [ { id: 'not-an-id', mimeType: 'font/woff2' } ] } );
		expect( sentOfType( 'rejected' ) ).toHaveLength( 1 );
		send( { type: 'routes', routes: [ '/about/' ] } );
		expect( sentOfType( 'evicted' ) ).toEqual( [
			expect.objectContaining( { ids: ids.slice( 0, 96 ) } ),
		] );
	} );

	async function completeWith( html: string ) {
		connect();
		send( { type: 'config', active: false, generating: false, complete: false } );
		send( { type: 'render', route: '/', title: 'Home', epoch: '1:1', revision: 1, html } );
		send( { type: 'config', active: true, generating: false, complete: true } );
		await settle();
	}

	const imagePage = `<main class="site"><section id="welcome"><h1>A meaningful first homepage</h1><p>Real generated content with an image.</p><img data-preview-image="${ assetId(
		1
	) }" alt=""></section></main>`;

	it( 'hands off to the first settled starter page while the homepage waits for photos', async () => {
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, starter: true } );
		render( 1, first );
		expect( roots ).toHaveLength( 1 );
		expect( roots[ 0 ].textContent ).toContain( 'A meaningful first homepage' );
		const cover = document.querySelector< HTMLElement >( '.preview-page' )!;
		expect( cover ).toHaveClass( 'is-pending' );
		const page = {
			type: 'render',
			route: '/',
			epoch: '1:1',
			title: 'Home',
			revision: 2,
			ready: true,
			html: imagePage,
			imageIds: [ assetId( 1 ) ],
		};
		send( page );
		expect( sentOfType( 'status' ) ).toHaveLength( 0 );
		send( { ...page, route: '/hours/', title: 'Hours', html: '<main>Hours</main>', imageIds: [] } );
		const cards = document.querySelectorAll< HTMLElement >( '.is-deck .preview-page' );
		expect( cards[ 0 ] ).toBe( cover );
		expect( cover.hidden ).toBe( false );
		expect( cover ).toHaveClass( 'is-pending' );
		expect( cards[ 1 ].hidden ).toBe( false );
		expect( cards[ 1 ] ).not.toHaveClass( 'is-pending' );
		expect( sentOfType( 'status' ) ).toEqual( [ expect.objectContaining( { homeReady: true } ) ] );

		send( { type: 'assets', assets: [ asset( assetId( 1 ), 'image/png' ) ] } );
		await vi.advanceTimersByTimeAsync( 100 );
		expect( cover ).toHaveClass( 'is-pending' );
		const image = roots[ 0 ].querySelector( 'img' )!;
		Object.defineProperty( image, 'complete', { value: true } );
		Object.defineProperty( image, 'naturalWidth', { value: 600 } );
		image.dispatchEvent( new Event( 'load' ) );
		await vi.advanceTimersByTimeAsync( 100 );
		expect( cards[ 0 ].hidden ).toBe( false );
		expect( cover ).not.toHaveClass( 'is-pending' );
		render( 3, first );
		expect( roots[ 0 ].textContent ).toContain( 'Real generated content with an image.' );
		expect( sentOfType( 'status' ) ).toHaveLength( 1 );
	} );

	it( 'waits for a starter background and releases the page if it fails to load', async () => {
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, starter: true } );
		const id = assetId( 1 );
		send( {
			type: 'render',
			route: '/',
			title: 'Home',
			epoch: '1:1',
			revision: 1,
			ready: true,
			html: `<main style="background-image:url(preview-asset:${ id })">A photo</main>`,
			imageIds: [ id ],
		} );
		const card = document.querySelector< HTMLElement >( '.preview-page' )!;
		expect( card ).toHaveClass( 'is-pending' );
		send( { type: 'image-failed', id } );
		await vi.advanceTimersByTimeAsync( 50 );
		expect( card.hidden ).toBe( false );
		expect( card ).not.toHaveClass( 'is-pending' );
	} );

	it( 'treats a failed image as settled for the completion cue', async () => {
		await completeWith( imagePage );
		expect( document.querySelector( '.is-polished' ) ).toBeNull();
		roots[ 0 ].querySelector( 'img' )!.dispatchEvent( new Event( 'error' ) );
		vi.advanceTimersByTime( 20 );
		expect( document.querySelector( '.is-polished' ) ).not.toBeNull();
	} );

	it( 'bounds the wait for a missing image so the cue starts before the host redirect', async () => {
		await completeWith( imagePage );
		vi.advanceTimersByTime( 1200 );
		expect( document.querySelector( '.is-polished' ) ).toBeNull();
		vi.advanceTimersByTime( 100 );
		expect( document.querySelector( '.is-polished' ) ).not.toBeNull();
	} );

	it( 'keeps only namespaced font faces, so non-ASCII families cannot collide across pages', () => {
		Object.defineProperty( CSSStyleSheet.prototype, 'replaceSync', {
			configurable: true,
			value( this: CSSStyleSheet, text: string ) {
				const element = document.createElement( 'style' );
				element.textContent = text;
				document.body.append( element );
				Object.defineProperty( this, 'cssRules', {
					configurable: true,
					value: element.sheet!.cssRules,
				} );
				element.remove();
			},
		} );
		connect();
		send( {
			type: 'render',
			route: '/',
			title: 'Home',
			epoch: '1:1',
			revision: 1,
			html: `<html><head><style>@font-face{font-family:"Café";font-weight:400}@font-face{font-family:Inter;font-weight:400;font-display:swap;src:url("blob:font-fixture") format("woff2");unicode-range:U+0000-00FF}h1{font-family:Inter,serif}</style></head><body>${ first }</body></html>`,
		} );
		const fonts = Array.from( document.head.querySelectorAll( 'style' ) )
			.map( ( element ) => element.textContent )
			.join( '\n' );
		expect( fonts ).toMatch( /@font-face\s*{[^}]*preview-/ );
		expect( fonts ).not.toContain( 'Café' );
		expect( fonts ).toContain( 'blob:font-fixture' );
		expect( fonts ).toMatch( /font-display:\s*swap/ );
		expect( fonts ).toMatch( /unicode-range:\s*U\+0000-00FF/ );
		expect( fonts ).not.toMatch( /font-family:\s*"?Inter/ );
	} );

	it( 'decodes a late background before using it, then reveals that element once', async () => {
		useMotion();
		let decoded: () => void = () => {};
		const decode = vi.fn( () => new Promise< void >( ( resolve ) => ( decoded = resolve ) ) );
		Object.defineProperty( HTMLImageElement.prototype, 'decode', {
			configurable: true,
			value: decode,
		} );
		const animate = vi.fn( () => ( { finished: Promise.resolve(), cancel: vi.fn() } ) );
		Object.defineProperty( Element.prototype, 'animate', { configurable: true, value: animate } );
		const id = assetId( 7 );
		connect();
		send( { type: 'config', active: false, generating: true, complete: false } );
		send( {
			type: 'render',
			route: '/',
			title: 'Home',
			epoch: '1:1',
			revision: 1,
			html: `<main class="site"><section id="welcome"><h1>A meaningful first homepage</h1><p>Real generated content before its background.</p><div id="hero" style="background-image:url(preview-asset:${ id })"></div></section></main>`,
		} );
		send( { type: 'config', active: true, generating: true, complete: false } );
		send( { type: 'assets', assets: [ asset( id, 'image/png' ) ] } );
		const hero = roots[ 0 ].querySelector( '#hero' ) as HTMLElement;
		expect( hero.getAttribute( 'style' ) ).not.toContain( 'blob:' );
		expect( animate ).not.toHaveBeenCalled();
		decoded();
		await settle();
		expect( hero.getAttribute( 'style' ) ).toContain( 'blob:asset-0' );
		expect( animate ).toHaveBeenCalledTimes( 1 );
		expect( animate.mock.contexts[ 0 ] ).toBe( hero );
		send( { type: 'assets', assets: [ asset( assetId( 8 ) ) ] } );
		await settle();
		expect( animate ).toHaveBeenCalledTimes( 1 );
		Reflect.deleteProperty( HTMLImageElement.prototype, 'decode' );
		Reflect.deleteProperty( Element.prototype, 'animate' );
	} );
} );

describe( 'responsive page composition', () => {
	function sizeScene( width: number, height: number ) {
		const viewport = document.querySelector( '.preview-viewport' )!;
		Object.defineProperty( viewport, 'clientWidth', { configurable: true, value: width } );
		Object.defineProperty( viewport, 'clientHeight', { configurable: true, value: height } );
	}

	function positions() {
		return Array.from( document.querySelectorAll< HTMLElement >( '.preview-page' ) ).map(
			( element ) => {
				const [ x, y, scale ] = element.style.transform.match( /[\d.]+/g )!.map( Number );
				return { x, y, width: 1040 * scale, scale };
			}
		);
	}

	function addPages( count: number ) {
		connect();
		render( 1, first );
		for ( let index = 1; index <= count; index++ ) {
			send( {
				type: 'render',
				route: `/page-${ index }/`,
				title: `Page ${ index }`,
				epoch: '1:1',
				revision: 1,
				html: preparePreviewDocument( first )!.html,
			} );
		}
		roots.forEach( ( root, index ) => {
			Object.defineProperty( root.firstElementChild, 'offsetHeight', {
				configurable: true,
				value: index === 0 ? 3200 : 1200 + index * 100,
			} );
		} );
		if ( count > 0 ) {
			send( {
				type: 'render',
				route: '/',
				title: 'Home',
				epoch: '1:1',
				revision: 2,
				html: preparePreviewDocument( first )!.html,
				ready: true,
			} );
		}
		send( { type: 'config', active: false, generating: false, complete: false } );
	}

	it( 'starts a solo homepage large and centered, then zooms out to keep all its sections visible', () => {
		sizeScene( 1090, 800 );
		addPages( 0 );
		const root = roots[ 0 ].firstElementChild!;
		Object.defineProperty( root, 'offsetHeight', { configurable: true, value: 600 } );
		send( { type: 'config', active: false, generating: false, complete: false } );
		const initial = positions()[ 0 ];
		expect( initial.width ).toBeGreaterThan( 900 );
		expect( initial.x + initial.width / 2 ).toBeCloseTo( 545 );
		Object.defineProperty( root, 'offsetHeight', { configurable: true, value: 3200 } );
		send( { type: 'config', active: false, generating: false, complete: false } );
		const grown = positions()[ 0 ];
		expect( grown.scale ).toBeLessThan( initial.scale );
		expect( grown.x + grown.width / 2 ).toBeCloseTo( 545 );
		expect( grown.y + 3200 * grown.scale ).toBeLessThanOrEqual( 800 );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.style.height ).toBe(
			'800px'
		);
	} );

	it.each( [ 720, 1090, 1570 ] )(
		'aligns the finished homepage with the brand gutter and gives companions equal widths at %i',
		( width ) => {
			sizeScene( width, 800 );
			addPages( 3 );
			const [ home, ...companions ] = positions();
			expect( home.x ).toBe( 0 );
			expect( home.width ).toBeGreaterThan( 400 );
			expect( companions[ 0 ].y ).toBe( home.y );
			companions.forEach( ( page ) => {
				expect( page.x - home.x - home.width ).toBeCloseTo( 24 );
				expect( page.width ).toBeCloseTo( companions[ 0 ].width );
				expect( page.x + page.width ).toBeCloseTo( width );
				expect( page.x + page.width ).toBeLessThanOrEqual( width );
			} );
			companions.slice( 1 ).forEach( ( page, index ) => {
				const previous = companions[ index ];
				expect( page.y - ( previous.y + ( 1300 + index * 100 ) * previous.scale ) ).toBeCloseTo(
					40
				);
			} );
			const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
			expect( parseFloat( scene.style.height ) ).toBeGreaterThanOrEqual(
				home.y + 3200 * home.scale
			);
		}
	);

	it.each( [ 350, 720, 1090, 1570 ] )(
		'fits Direct companions beside a homepage that is still composing at %i',
		( width ) => {
			sizeScene( width, 800 );
			connect();
			send( { type: 'config', active: false, generating: true, complete: false, early: true } );
			render( 1, first );
			for ( const route of [ '/community/', '/pastries/' ] ) {
				send( {
					type: 'render',
					route,
					title: route,
					epoch: '1:1',
					revision: 1,
					html: preparePreviewDocument( first )!.html,
				} );
			}
			roots.forEach( ( root, index ) => {
				Object.defineProperty( root.firstElementChild, 'offsetHeight', {
					configurable: true,
					value: index === 0 ? 3200 : 1400,
				} );
			} );
			send( { type: 'config', active: false, generating: true, complete: false, early: true } );
			expect(
				document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation
			).toBe( 'building' );
			expect(
				Array.from( document.querySelectorAll< HTMLElement >( '.preview-page' ) ).every(
					( element ) => ! element.hidden
				)
			).toBe( true );
			const [ home, ...companions ] = positions();
			// Only a narrow scene keeps the building homepage fitted to its height.
			expect( home.y + 3200 * home.scale <= 800 ).toBe( width < 620 );
			companions.forEach( ( page ) => {
				expect( page.x ).toBeGreaterThanOrEqual( 0 );
				expect( page.x + page.width ).toBeLessThanOrEqual( width + 0.5 );
				// Narrow scenes stack companions below the homepage, wider ones beside it.
				const clearance =
					width < 620 ? page.y - ( home.y + 3200 * home.scale ) : page.x - ( home.x + home.width );
				expect( clearance ).toBeGreaterThan( 0 );
			} );
		}
	);

	function buildingScene( width: number, early: boolean ) {
		sizeScene( width, 800 );
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, early } );
		render( 1, first );
		send( {
			type: 'render',
			route: '/community/',
			title: 'Community',
			epoch: '1:1',
			revision: 1,
			html: preparePreviewDocument( first )!.html,
		} );
		roots.forEach( ( root, index ) => {
			Object.defineProperty( root.firstElementChild, 'offsetHeight', {
				configurable: true,
				value: index === 0 ? 3200 : 1400,
			} );
		} );
		send( { type: 'config', active: false, generating: true, complete: false, early } );
	}

	it.each( [ 1090, 1570 ] )(
		'fills the desktop row with a Direct companion while the homepage builds at %i',
		( width ) => {
			buildingScene( width, true );
			expect(
				document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation
			).toBe( 'building' );
			const [ home, companion ] = positions();
			// The showcase widths: the height-fit homepage left most of the row empty.
			expect( home.x ).toBe( 0 );
			expect( home.width ).toBeCloseTo( ( width - 24 ) / 1.6 );
			expect( companion.x - home.width ).toBeCloseTo( 24 );
			expect( companion.x + companion.width ).toBeCloseTo( width );
		}
	);

	it( 'keeps the Fast homepage fitted to the height while it builds', () => {
		buildingScene( 1090, false );
		const pages = document.querySelectorAll< HTMLElement >( '.preview-page' );
		expect( pages[ 1 ].hidden ).toBe( true );
		const [ x, , scale ] = pages[ 0 ].style.transform.match( /[\d.]+/g )!.map( Number );
		const home = { x, scale };
		// 748px of usable height over a 3200px homepage, centred in the 1090px scene.
		expect( home.scale ).toBeCloseTo( 0.23375 );
		expect( home.x ).toBeCloseTo( ( 1090 - 1040 * 0.23375 ) / 2 );
	} );

	it.each( [
		[ true, '/page-2/' ],
		[ false, '/page-1/' ],
	] )( 'stacks companion pages in roster order only in Direct (early %s)', ( early, upper ) => {
		sizeScene( 1090, 800 );
		addPages( 2 );
		send( { type: 'routes', routes: [ '/', '/page-2/', '/page-1/' ] } );
		send( { type: 'config', active: false, generating: false, complete: false, early } );
		const [ , pageOne, pageTwo ] = positions();
		expect( pageOne.y < pageTwo.y ? '/page-1/' : '/page-2/' ).toBe( upper );
	} );

	it( 'keeps the finished mobile homepage readable with companion pages below', () => {
		sizeScene( 350, 700 );
		addPages( 6 );
		const [ home, ...companions ] = positions();
		expect( home.x + home.width / 2 ).toBeCloseTo( 175 );
		expect( home.width ).toBeCloseTo( 350 );
		companions.forEach( ( page ) => {
			expect( page.y ).toBeGreaterThan( home.y + 3200 * home.scale );
			expect( page.x + page.width ).toBeLessThanOrEqual( 350 );
		} );
		expect(
			parseFloat( document.querySelector< HTMLElement >( '.preview-scene' )!.style.height )
		).toBeGreaterThan( 700 );
	} );
} );

describe( 'homepage-first presentation', () => {
	function page( route: string, revision: number, ready = false, text = first, epoch = '1:1' ) {
		send( {
			type: 'render',
			route,
			revision,
			ready,
			title: route,
			epoch,
			html: preparePreviewDocument( text )!.html,
		} );
	}
	it( 'buffers companion revisions and releases the latest when only homepage readiness changes', () => {
		connect();
		page( '/', 1 );
		page( '/story/', 1 );
		page(
			'/story/',
			2,
			false,
			first.replace( 'Real generated content', 'The latest story content' )
		);
		const companion = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
		expect( companion.hidden ).toBe( true );
		expect( roots[ 1 ].textContent ).toContain( 'The latest story content' );
		page( '/', 2, true );
		expect( companion.hidden ).toBe( false );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation ).toBe(
			'showcase'
		);
	} );
	it( 'resets the gate when the homepage starts a new epoch', () => {
		connect();
		page( '/', 1, true );
		page( '/story/', 1 );
		page( '/', 2, false, first, '1:2' );
		expect( document.querySelectorAll< HTMLElement >( '.preview-page' )[ 0 ].hidden ).toBe( true );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation ).toBe(
			'building'
		);
	} );
	it( 'shows a Direct companion beside a composing homepage without motion when motion is reduced', () => {
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, early: true } );
		page( '/', 1 );
		page( '/community/', 1 );
		const [ home, companion ] = document.querySelectorAll< HTMLElement >( '.preview-page' );
		expect( home.hidden ).toBe( false );
		expect( companion.hidden ).toBe( false );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation ).toBe(
			'building'
		);
	} );
	it( 'waits for a meaningful homepage before showing a Direct companion', () => {
		const heading =
			'<main class="site"><section id="welcome"><h1>Opening soon</h1></section></main>';
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, early: true } );
		page( '/', 1, false, heading );
		page( '/community/', 1 );
		const companion = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
		expect( companion.hidden ).toBe( true );
		page( '/', 2 );
		expect( companion.hidden ).toBe( false );
	} );
	it( 'keeps an earlier-epoch Direct companion hidden after a retry until its new document arrives', () => {
		connect();
		send( { type: 'config', active: false, generating: true, complete: false, early: true } );
		// A retried page is a new element, so pages are told apart by what they show.
		const visible = () =>
			Array.from( document.querySelectorAll< HTMLElement >( '.preview-page' ) )
				.filter( ( element ) => ! element.hidden )
				.map( ( element ) => {
					const root = roots.find( ( item ) => element.contains( item.host ) );
					return root?.textContent?.match(
						/First attempt|Second attempt|Late first|Real generated/
					)?.[ 0 ];
				} );
		page( '/', 1 );
		page( '/community/', 1, false, first.replace( 'Real generated content', 'First attempt' ) );
		expect( visible() ).toEqual( [ 'Real generated', 'First attempt' ] );
		// The retried homepage arrives first; the first attempt's companion must not return.
		page( '/', 1, false, first, '2:0' );
		expect( visible() ).toEqual( [ 'Real generated' ] );
		page(
			'/community/',
			1,
			false,
			first.replace( 'Real generated content', 'Second attempt' ),
			'2:0'
		);
		// A late packet from the superseded attempt cannot replace the new document.
		page( '/community/', 2, false, first.replace( 'Real generated content', 'Late first' ) );
		expect( visible() ).toEqual( [ 'Real generated', 'Second attempt' ] );
	} );
	it.each( [ {}, { early: false } ] )(
		'keeps a Fast companion buffered until the homepage is ready (%o)',
		( flag ) => {
			connect();
			send( { type: 'config', active: false, generating: true, complete: false, ...flag } );
			page( '/', 1 );
			page( '/community/', 1 );
			const companion = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
			expect( companion.hidden ).toBe( true );
			page( '/', 2, true );
			expect( companion.hidden ).toBe( false );
		}
	);
	it( 'releases buffered pages immediately on host completion, even without a ready preview', () => {
		connect();
		page( '/', 1 );
		page( '/story/', 1 );
		send( { type: 'config', active: false, generating: false, complete: true } );
		expect(
			Array.from( document.querySelectorAll< HTMLElement >( '.preview-page' ) ).every(
				( element ) => ! element.hidden
			)
		).toBe( true );
	} );
} );

describe( 'homepage section presentation', () => {
	let animate: Mock< ( this: Element ) => unknown >;
	let previousAnimate: PropertyDescriptor | undefined;
	let previousRangeRects: PropertyDescriptor | undefined;

	beforeEach( () => {
		vi.mocked( window.matchMedia ).mock.results[ 0 ].value.matches = false;
		const computedStyle = window.getComputedStyle;
		vi.spyOn( window, 'getComputedStyle' ).mockImplementation( ( element ) => {
			const style = computedStyle( element );
			if ( ! style.opacity ) {
				style.opacity = '1';
			}
			return style;
		} );
		const bounds = {
			x: 0,
			y: 0,
			left: 0,
			top: 0,
			right: 1040,
			bottom: 300,
			width: 1040,
			height: 300,
			toJSON: () => ( {} ),
		};
		vi.spyOn( Element.prototype, 'getBoundingClientRect' ).mockReturnValue( bounds );
		previousRangeRects = Object.getOwnPropertyDescriptor( Range.prototype, 'getClientRects' );
		Object.defineProperty( Range.prototype, 'getClientRects', {
			configurable: true,
			value: () => [ bounds ],
		} );
		previousAnimate = Object.getOwnPropertyDescriptor( Element.prototype, 'animate' );
		animate = vi.fn( () => ( { finished: Promise.resolve(), cancel: vi.fn() } ) );
		Object.defineProperty( Element.prototype, 'animate', { configurable: true, value: animate } );
		const viewport = document.querySelector( '.preview-viewport' )!;
		Object.defineProperty( viewport, 'clientWidth', { configurable: true, value: 1090 } );
		Object.defineProperty( viewport, 'clientHeight', { configurable: true, value: 800 } );
		connect();
	} );

	afterEach( () => {
		for ( const [ prototype, property, descriptor ] of [
			[ Element.prototype, 'animate', previousAnimate ],
			[ Range.prototype, 'getClientRects', previousRangeRects ],
		] as const ) {
			if ( descriptor ) {
				Object.defineProperty( prototype, property, descriptor );
			} else {
				Reflect.deleteProperty( prototype, property );
			}
		}
	} );

	function flights() {
		return animate.mock.contexts.filter( ( node: Element ) =>
			node.classList.contains( 'preview-flight' )
		);
	}

	function starterPage( route: string, ready: boolean, revision: number ) {
		send( {
			type: 'render',
			route,
			title: route,
			epoch: '1:0',
			revision,
			ready,
			html: preparePreviewDocument( first.replace( 'Real generated', ready ? 'Final' : 'Draft' ) )!
				.html,
		} );
	}

	it( 'reserves the cover before the homepage has its first draft', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, starter: true } );
		send( { type: 'routes', routes: [ '/story/' ] } );
		starterPage( '/story/', true, 1 );
		await vi.advanceTimersByTimeAsync( 500 );
		const [ cover, story ] = document.querySelectorAll< HTMLElement >( '.preview-page' );
		const positions = [ cover.style.transform, story.style.transform ];
		expect( cover ).toHaveClass( 'is-empty', 'is-pending' );
		expect( story ).not.toHaveClass( 'is-pending' );

		send( { type: 'routes', routes: [ '/', '/story/' ] } );
		starterPage( '/', false, 1 );
		await vi.advanceTimersByTimeAsync( 50 );
		expect( cover ).not.toHaveClass( 'is-empty' );
		expect( cover ).toHaveClass( 'is-pending' );
		starterPage( '/', true, 2 );
		await vi.advanceTimersByTimeAsync( 500 );
		expect( cover ).not.toHaveClass( 'is-pending' );
		expect( [ cover.style.transform, story.style.transform ] ).toEqual( positions );
	} );

	it( 'keeps a blurred draft in its slot when another starter page finishes first', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, starter: true } );
		const routes = [ '/', '/story/', '/hours/' ];
		send( { type: 'routes', routes } );
		for ( const route of routes ) {
			starterPage( route, false, 1 );
		}
		await vi.advanceTimersByTimeAsync( 500 );
		const [ home, story, hours ] = document.querySelectorAll< HTMLElement >( '.preview-page' );
		expect( home ).toHaveClass( 'is-pending' );
		expect( story ).toHaveClass( 'is-pending' );
		expect( hours.hidden ).toBe( true );
		expect( document.querySelector( '.preview-title:not([hidden])' ) ).toBeNull();
		const cover = home.style.transform;
		const firstSlot = story.style.transform;
		expect( firstSlot ).not.toBe( cover );
		expect( roots[ 1 ].textContent ).toContain( 'Draft content' );
		expect( port.postMessage ).toHaveBeenCalledWith(
			expect.objectContaining( { type: 'status', homeReady: false, hasPlaceholders: true } )
		);

		starterPage( '/hours/', true, 2 );
		await vi.advanceTimersByTimeAsync( 50 );
		expect( hours.hidden ).toBe( false );
		expect( hours ).toHaveClass( 'is-pending' );
		await vi.advanceTimersByTimeAsync( 500 );
		expect( hours ).not.toHaveClass( 'is-pending' );
		expect( story ).toHaveClass( 'is-pending' );
		expect( home ).toHaveClass( 'is-pending' );
		expect( story.style.transform ).toBe( firstSlot );

		starterPage( '/story/', true, 2 );
		starterPage( '/', true, 2 );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( document.querySelector( '.is-pending' ) ).toBeNull();
		expect( roots[ 1 ].textContent ).toContain( 'Final content' );
		expect( roots ).toHaveLength( 3 );
		expect( story.style.transform ).toBe( firstSlot );
		expect( home.style.transform ).toBe( cover );
		expect( flights() ).toHaveLength( 0 );
	} );

	it( 'bounds a queued image download without ever bringing a draft into focus', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, starter: true } );
		send( { type: 'routes', routes: [ '/', '/story/', '/hours/' ] } );
		starterPage( '/', false, 1 );
		starterPage( '/story/', false, 1 );
		send( {
			type: 'render',
			route: '/hours/',
			title: 'Hours',
			epoch: '1:0',
			revision: 1,
			ready: true,
			imageIds: [ assetId( 1 ) ],
			html: preparePreviewDocument( first )!.html,
		} );
		await vi.advanceTimersByTimeAsync( 9000 );
		const [ home, story, hours ] = document.querySelectorAll< HTMLElement >( '.preview-page' );
		expect( home ).toHaveClass( 'is-pending' );
		expect( story ).toHaveClass( 'is-pending' );
		expect( hours.hidden ).toBe( false );
		expect( hours ).not.toHaveClass( 'is-pending' );
	} );

	it( 'introduces batched pages blurred, then focuses each once without replacing its card', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, starter: true } );
		const routes = [ '/', '/story/', '/hours/' ];
		send( { type: 'routes', routes } );
		for ( const route of routes ) {
			starterPage( route, true, 1 );
		}
		const focused = () =>
			document.querySelectorAll( '.preview-page:not([hidden]):not(.is-pending)' );
		const pending = () => document.querySelectorAll( '.is-pending:not([hidden])' );
		await vi.advanceTimersByTimeAsync( 50 );
		const [ home, story ] = pending();
		expect( pending() ).toHaveLength( 2 );
		expect( focused() ).toHaveLength( 0 );
		await vi.advanceTimersByTimeAsync( 470 );
		expect( focused()[ 0 ] ).toBe( home );
		expect( pending() ).toHaveLength( 1 );
		await vi.advanceTimersByTimeAsync( 470 );
		expect( focused()[ 1 ] ).toBe( story );
		const hours = pending()[ 0 ];
		expect( hours ).toBeDefined();
		await vi.advanceTimersByTimeAsync( 470 );
		expect( focused()[ 2 ] ).toBe( hours );
		expect( pending() ).toHaveLength( 0 );
		render( 1, first, '1:1', true );
		await vi.advanceTimersByTimeAsync( 50 );
		expect( focused()[ 0 ] ).toBe( home );
		expect( roots ).toHaveLength( 3 );
	} );

	it.each( [
		[ 1090, 800 ],
		[ 350, 476 ],
	] )(
		'extends the starter deck downward at %i × %i and follows new cards until a manual scroll',
		async ( width, height ) => {
			const viewport = document.querySelector< HTMLElement >( '.preview-viewport' )!;
			const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
			Object.defineProperty( viewport, 'clientWidth', { value: width } );
			Object.defineProperty( viewport, 'clientHeight', { value: height } );
			const routes = [
				'/',
				'/story/',
				'/hours/',
				'/team/',
				'/visit/',
				'/shop/',
				'/events/',
				'/join/',
			];
			send( { type: 'config', active: true, generating: true, complete: false, starter: true } );
			const addPages = async ( from: number, to: number ) => {
				send( { type: 'routes', routes: routes.slice( 0, to ) } );
				routes.slice( from, to ).forEach( ( route ) => starterPage( route, true, 1 ) );
				await vi.advanceTimersByTimeAsync( 2500 );
			};
			const positions = () =>
				Array.from(
					scene.querySelectorAll< HTMLElement >( '.preview-page:not([hidden])' ),
					( card ) => card.style.transform
				);

			await addPages( 0, 4 );
			const firstFour = positions();
			expect( firstFour ).toHaveLength( 4 );
			expect( viewport.scrollTop ).toBe( 0 );
			await addPages( 4, 7 );
			const seven = positions();
			expect( seven.slice( 0, 4 ) ).toEqual( firstFour );
			expect( seven ).toHaveLength( 7 );
			const centers = seven.map( ( transform ) =>
				Number( transform.match( /translate\([^,]+,\s*([\d.]+)px/ )?.[ 1 ] )
			);
			for ( let index = 4; index < centers.length; index++ ) {
				expect( centers[ index ] ).toBeGreaterThan( Math.max( ...centers.slice( 0, index ) ) );
			}
			const bottom = parseFloat( scene.style.height );
			expect( bottom ).toBeGreaterThan( height );
			expect( viewport.scrollTop ).toBe( bottom - height );

			viewport.dispatchEvent( new WheelEvent( 'wheel' ) );
			viewport.scrollTop = 0;
			await addPages( 7, 8 );
			expect( parseFloat( scene.style.height ) ).toBeGreaterThan( bottom );
			expect( viewport.scrollTop ).toBe( 0 );
			send( { type: 'routes', routes: routes.slice( 0, 4 ) } );
			expect( parseFloat( scene.style.height ) ).toBe( height );
		}
	);

	it( 'drops unfilled slots when the starter roster shrinks or the host finishes', async () => {
		const config = {
			type: 'config',
			active: true,
			generating: true,
			complete: false,
			starter: true,
		};
		send( config );
		const placeholders = () => document.querySelectorAll( '.is-pending:not([hidden])' );
		send( { type: 'routes', routes: [ '/', '/one/', '/two/' ] } );
		render( 1, first, '1:0', true );
		await vi.advanceTimersByTimeAsync( 500 );
		expect( placeholders() ).toHaveLength( 1 );
		send( { type: 'routes', routes: [ '/' ] } );
		expect( placeholders() ).toHaveLength( 0 );
		send( { type: 'routes', routes: [ '/', '/three/' ] } );
		expect( placeholders() ).toHaveLength( 1 );
		send( { ...config, complete: true, generating: false } );
		expect( placeholders() ).toHaveLength( 0 );
	} );

	it( 'features the hero received behind the design card once the preview becomes active', async () => {
		render( 1, first );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 0 );
		send( { type: 'config', active: true, generating: true, complete: false } );
		await vi.advanceTimersByTimeAsync( 20 );
		expect( flights() ).toHaveLength( 1 );
		render( 2, first.replace( 'Real generated content', 'Updated generated content' ) );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 1 );
	} );

	it( 'waits for the body of an existing section and settles its latest revision before featuring it', async () => {
		const heading =
			'<main class="site"><section id="welcome"><h1>A meaningful first homepage</h1></section></main>';
		render( 1, heading );
		send( { type: 'config', active: true, generating: true, complete: false } );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 0 );
		render( 2, first );
		await vi.advanceTimersByTimeAsync( 700 );
		render( 3, first.replace( 'Real generated content', 'The composed section content' ) );
		await vi.advanceTimersByTimeAsync( 700 );
		expect( flights() ).toHaveLength( 0 );
		await vi.advanceTimersByTimeAsync( 600 );
		expect( flights() ).toHaveLength( 1 );
		expect( roots.at( -1 )!.textContent ).toContain( 'The composed section content' );
	} );

	it( 'releases a legitimate heading-only section when the page is ready and skips decorative sections', async () => {
		const heading =
			'<main class="site"><section id="welcome"><h1>A meaningful first homepage with only a heading</h1></section><section id="decoration"></section></main>';
		render( 1, heading );
		send( { type: 'config', active: true, generating: true, complete: false } );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 0 );
		send( {
			type: 'render',
			route: '/',
			title: 'Homepage',
			epoch: '1:1',
			revision: 2,
			ready: true,
			html: preparePreviewDocument( heading )!.html,
		} );
		await vi.advanceTimersByTimeAsync( 20 );
		expect( flights() ).toHaveLength( 1 );
	} );

	it( 'features a Direct section as it streams, without waiting for it to settle', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, early: true } );
		render( 1, first );
		await vi.advanceTimersByTimeAsync( 20 );
		expect( flights() ).toHaveLength( 1 );
		render( 2, first.replace( 'Real generated content', 'Still streaming content' ) );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 1 );
	} );

	it( 'features a heading-only Direct section without a ready page', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, early: true } );
		render(
			1,
			'<main class="site"><section id="welcome"><h1>A meaningful first homepage with only a heading</h1></section><section id="decoration"></section></main>'
		);
		await vi.advanceTimersByTimeAsync( 20 );
		expect( flights() ).toHaveLength( 1 );
	} );

	it( 'still settles a Fast section before featuring it', async () => {
		send( { type: 'config', active: true, generating: true, complete: false, early: false } );
		render( 1, first );
		await vi.advanceTimersByTimeAsync( 20 );
		expect( flights() ).toHaveLength( 0 );
		await vi.advanceTimersByTimeAsync( 1300 );
		expect( flights() ).toHaveLength( 1 );
	} );

	describe.each( [
		[ true, 0 ],
		[ false, 1 ],
	] )( 'a page whose known sections change (early %s)', ( early, fades ) => {
		const details =
			'<section id="details"><h2>More content</h2><p>A second real section.</p></section>';
		const welcome =
			'<section id="welcome"><h1>A meaningful first homepage</h1><p>Real generated content, available before images or later sections.</p></section>';
		it.each( [
			[ 'drops one', `<main class="site">${ welcome }</main>` ],
			[ 'reorders them', `<main class="site">${ details }${ welcome }</main>` ],
		] )( 'fades only outside Direct when it %s', async ( _change, next ) => {
			send( { type: 'config', active: true, generating: true, complete: false, early } );
			render( 1, `<main class="site">${ welcome }${ details }</main>` );
			await vi.advanceTimersByTimeAsync( 6000 );
			const fade = () =>
				animate.mock.calls.filter(
					( call ) =>
						( ( call as unknown[] )[ 0 ] as Keyframe[] | undefined )?.[ 0 ]?.opacity === 0.55
				).length;
			const before = fade();
			render( 2, next );
			await vi.advanceTimersByTimeAsync( 100 );
			expect( fade() - before ).toBe( fades );
		} );
	} );

	it( 'shows waiting sections immediately when the host completes', async () => {
		render( 1, first );
		send( { type: 'config', active: true, generating: true, complete: false } );
		expect( roots[ 0 ].querySelector< HTMLElement >( '#welcome' )!.style.visibility ).toBe(
			'hidden'
		);
		send( { type: 'assets', assets: [] } );
		expect( roots[ 0 ].querySelector< HTMLElement >( '#welcome' )!.style.visibility ).toBe(
			'hidden'
		);
		send( { type: 'config', active: true, generating: false, complete: true } );
		await vi.advanceTimersByTimeAsync( 1500 );
		expect( flights() ).toHaveLength( 0 );
		expect( roots[ 0 ].querySelector< HTMLElement >( '#welcome' )!.style.visibility ).toBe( '' );
	} );

	it( 'keeps the camera off a companion page while its sections arrive', async () => {
		// Stacked at 480 px the story page lands below a 100 px viewport.
		const viewport = document.querySelector< HTMLElement >( '.preview-viewport' )!;
		Object.defineProperty( viewport, 'clientWidth', { configurable: true, value: 480 } );
		Object.defineProperty( viewport, 'clientHeight', { configurable: true, value: 100 } );
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		Object.defineProperty( scene, 'offsetHeight', { configurable: true, value: 4000 } );
		const hours =
			'<section id="hours"><h2>Opening hours</h2><p>Tuesday to Sunday, seven to three.</p></section>';
		const story = ( revision: number, extra: string ) =>
			send( {
				type: 'render',
				route: '/story/',
				revision,
				title: 'Story',
				epoch: '1:1',
				html: preparePreviewDocument( first.replace( '</main>', `${ extra }</main>` ) )!.html,
			} );
		send( {
			type: 'render',
			route: '/',
			revision: 1,
			ready: true,
			title: 'Home',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		send( { type: 'config', active: true, generating: true, complete: false } );
		story( 1, '' );
		await vi.advanceTimersByTimeAsync( 5000 );
		expect( scene.dataset.presentation ).toBe( 'showcase' );
		story( 2, hours );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( roots[ 1 ].textContent ).toContain( 'Opening hours' );
		expect( viewport.scrollTop ).toBe( 0 );
	} );

	it( 'keeps rendering after the user takes the camera while sections arrive', async () => {
		const viewport = document.querySelector< HTMLElement >( '.preview-viewport' )!;
		Object.defineProperty( viewport, 'clientWidth', { configurable: true, value: 480 } );
		Object.defineProperty( viewport, 'clientHeight', { configurable: true, value: 100 } );
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		Object.defineProperty( scene, 'offsetHeight', { configurable: true, value: 4000 } );
		const hours =
			'<section id="hours"><h2>Opening hours</h2><p>Tuesday to Sunday, seven to three.</p></section>';
		const cakes =
			'<section id="cakes"><h2>Cakes to order</h2><p>Three days ahead, please.</p></section>';
		const story = ( revision: number, extra: string ) =>
			send( {
				type: 'render',
				route: '/story/',
				revision,
				title: 'Story',
				epoch: '1:1',
				html: preparePreviewDocument( first.replace( '</main>', `${ extra }</main>` ) )!.html,
			} );
		send( {
			type: 'render',
			route: '/',
			revision: 1,
			ready: true,
			title: 'Home',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		send( { type: 'config', active: true, generating: true, complete: false } );
		story( 1, '' );
		await vi.advanceTimersByTimeAsync( 5000 );
		expect( scene.dataset.presentation ).toBe( 'showcase' );
		story( 2, hours );
		await vi.advanceTimersByTimeAsync( 100 );
		viewport.dispatchEvent( new Event( 'wheel' ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		story( 3, hours + cakes );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( roots[ 1 ].textContent ).toContain( 'Cakes to order' );
	} );

	describe( 'Direct companion pages while the homepage composes', () => {
		const community = ( sections: string ) =>
			`<main class="site"><section id="gathering"><h1>Come gather with neighbours</h1><p>Weekly meetups in the bakery garden for everyone.</p></section>${ sections }</main>`;
		const events =
			'<section id="events"><h2>Upcoming events</h2><p>Bread classes every Saturday morning.</p></section>';
		const volunteers =
			'<section id="volunteers"><h2>Volunteer with us</h2><p>Help us run the community oven.</p></section>';
		const sendCommunity = ( revision: number, html: string, title = 'Community' ) =>
			send( {
				type: 'render',
				route: '/community/',
				revision,
				title,
				epoch: '1:1',
				html: preparePreviewDocument( html )!.html,
			} );

		function compose( flag: Record< string, unknown > ) {
			send( { type: 'config', active: true, generating: true, complete: false, ...flag } );
			render( 1, first );
			sendCommunity( 1, community( events ) );
		}

		it( 'reveals a Direct page before homepage readiness and flies in each section that arrives', async () => {
			compose( { early: true } );
			await vi.advanceTimersByTimeAsync( 6000 );
			const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
			const companion = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
			expect( scene.dataset.presentation ).toBe( 'building' );
			expect( companion.hidden ).toBe( false );
			// The homepage hero and the first community section; the second shows in place.
			expect( flights() ).toHaveLength( 2 );
			expect( roots[ 1 ].querySelector< HTMLElement >( '#events' )!.style.visibility ).toBe( '' );
			sendCommunity( 2, community( events + volunteers ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( 3 );
			sendCommunity( 3, community( events + volunteers ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( 3 );
			expect( roots[ 1 ].querySelector< HTMLElement >( '#volunteers' )!.style.visibility ).toBe(
				''
			);
		} );

		// Replayed Direct drafts anchor an empty section, then fill the same ID.
		const draft = ( body: string ) => `<section id="events">${ body }</section>`;
		const filled = draft( '<h2>Upcoming events</h2><p>Bread classes every Saturday morning.</p>' );
		const replaced = draft( '<h2>This week</h2><p>A pizza night on the first Friday.</p>' );

		it( 'flies a Direct section once when an anchored draft first gets content, per epoch', async () => {
			send( { type: 'config', active: true, generating: true, complete: false, early: true } );
			render( 1, first );
			sendCommunity( 1, community( draft( '' ) ) );
			await vi.advanceTimersByTimeAsync( 6000 );
			// The homepage hero and the community hero; the empty draft waits.
			expect( flights() ).toHaveLength( 2 );
			sendCommunity( 2, community( filled ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( 3 );
			sendCommunity( 3, community( replaced ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( 3 );
			expect( roots[ 1 ].querySelector< HTMLElement >( '#events' )!.style.visibility ).toBe( '' );
			// A retried attempt is a new page, so its sections arrive anew.
			render( 1, first, '2:0' );
			await vi.advanceTimersByTimeAsync( 4000 );
			const before = flights().length;
			send( {
				type: 'render',
				route: '/community/',
				revision: 1,
				title: 'Community',
				epoch: '2:0',
				html: preparePreviewDocument( community( draft( '' ) ) )!.html,
			} );
			await vi.advanceTimersByTimeAsync( 2000 );
			send( {
				type: 'render',
				route: '/community/',
				revision: 2,
				title: 'Community',
				epoch: '2:0',
				html: preparePreviewDocument( community( filled ) )!.html,
			} );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights().length - before ).toBe( 2 );
		} );

		it( 'never replays Direct sections painted while reduced motion was on', async () => {
			const media = vi.mocked( window.matchMedia ).mock.results[ 0 ].value;
			const onChange = media.addEventListener.mock.calls.find(
				( [ type ]: [ string ] ) => type === 'change'
			)[ 1 ];
			media.matches = true;
			compose( { early: true } );
			await vi.advanceTimersByTimeAsync( 6000 );
			expect( flights() ).toHaveLength( 0 );
			expect( document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ].hidden ).toBe(
				false
			);
			media.matches = false;
			onChange();
			await vi.advanceTimersByTimeAsync( 6000 );
			expect( flights() ).toHaveLength( 0 );
			sendCommunity( 2, community( events + volunteers ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( 1 );
		} );

		it( 'flies Direct sections composed behind the design card on the first activation', async () => {
			send( { type: 'config', active: false, generating: true, complete: false, early: true } );
			render( 1, first );
			sendCommunity( 1, community( events ) );
			await vi.advanceTimersByTimeAsync( 3000 );
			expect( flights() ).toHaveLength( 0 );
			send( { type: 'config', active: true, generating: true, complete: false, early: true } );
			await vi.advanceTimersByTimeAsync( 8000 );
			// The homepage hero and one community section; the other shows in place.
			expect( flights() ).toHaveLength( 2 );
			send( { type: 'config', active: false, generating: true, complete: false, early: true } );
			send( { type: 'config', active: true, generating: true, complete: false, early: true } );
			await vi.advanceTimersByTimeAsync( 8000 );
			expect( flights() ).toHaveLength( 2 );
		} );

		it( 'flies one new section per Direct page at a time and shows the rest in place', async () => {
			const extra = ( id: string ) =>
				`<section id="${ id }"><h2>Section ${ id }</h2><p>More community content arrives here.</p></section>`;
			send( { type: 'config', active: true, generating: true, complete: false, early: true } );
			render( 1, first );
			await vi.advanceTimersByTimeAsync( 3000 );
			const before = flights().length;
			sendCommunity( 1, community( [ 'a', 'b', 'c', 'd', 'e' ].map( extra ).join( '' ) ) );
			await vi.advanceTimersByTimeAsync( 3000 );
			expect( flights().length - before ).toBe( 1 );
			const page = roots.find( ( root ) => root.querySelector( '#gathering' ) )!;
			for ( const id of [ 'gathering', 'a', 'b', 'c', 'd', 'e' ] ) {
				expect( page.querySelector< HTMLElement >( `#${ id }` )!.style.visibility ).toBe( '' );
			}
		} );

		it.each( [ 'inactive', 'hidden' ] )(
			'flies only the Direct sections that arrived while the preview was %s, once it is shown',
			async ( state ) => {
				compose( { early: true } );
				await vi.advanceTimersByTimeAsync( 6000 );
				const before = flights().length;
				const conceal = () =>
					state === 'inactive'
						? send( {
								type: 'config',
								active: false,
								generating: true,
								complete: false,
								early: true,
							} )
						: ( Object.defineProperty( document, 'hidden', { configurable: true, value: true } ),
							document.dispatchEvent( new Event( 'visibilitychange' ) ) );
				const reveal = () =>
					state === 'inactive'
						? send( {
								type: 'config',
								active: true,
								generating: true,
								complete: false,
								early: true,
							} )
						: ( Reflect.deleteProperty( document, 'hidden' ),
							document.dispatchEvent( new Event( 'visibilitychange' ) ) );
				conceal();
				sendCommunity( 2, community( events + volunteers ) );
				await vi.advanceTimersByTimeAsync( 2000 );
				expect( flights() ).toHaveLength( before );
				reveal();
				await vi.advanceTimersByTimeAsync( 6000 );
				expect( flights() ).toHaveLength( before + 1 );
				expect( roots[ 1 ].querySelector< HTMLElement >( '#volunteers' )!.style.visibility ).toBe(
					''
				);
				conceal();
				reveal();
				await vi.advanceTimersByTimeAsync( 6000 );
				expect( flights() ).toHaveLength( before + 1 );
			}
		);

		it( 'leaves a Fast showcase page still when an anchored draft is filled', async () => {
			send( { type: 'config', active: true, generating: true, complete: false } );
			send( {
				type: 'render',
				route: '/',
				revision: 1,
				ready: true,
				title: 'Home',
				epoch: '1:1',
				html: preparePreviewDocument( first )!.html,
			} );
			sendCommunity( 1, community( draft( '' ) ) );
			await vi.advanceTimersByTimeAsync( 6000 );
			expect(
				document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation
			).toBe( 'showcase' );
			const before = flights().length;
			sendCommunity( 2, community( filled ) );
			await vi.advanceTimersByTimeAsync( 2000 );
			expect( flights() ).toHaveLength( before );
			expect( roots[ 1 ].textContent ).toContain( 'Upcoming events' );
		} );

		it( 'renames a Direct page on a title-only revision with unchanged HTML', async () => {
			compose( { early: true } );
			await vi.advanceTimersByTimeAsync( 6000 );
			sendCommunity( 2, community( events ), 'Our community' );
			await vi.advanceTimersByTimeAsync( 100 );
			const labels = Array.from(
				document.querySelectorAll< HTMLElement >( '.preview-title' ),
				( label ) => label.textContent
			);
			expect( labels ).toContain( 'Our community' );
			expect( labels ).not.toContain( 'Community' );
		} );

		it.each( [ {}, { early: false } ] )(
			'keeps a Fast page buffered and still while the homepage composes (%o)',
			async ( flag ) => {
				compose( flag );
				await vi.advanceTimersByTimeAsync( 6000 );
				const companion = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
				expect(
					document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation
				).toBe( 'building' );
				expect( companion.hidden ).toBe( true );
				expect( flights() ).toHaveLength( 1 );
				sendCommunity( 2, community( events + volunteers ) );
				await vi.advanceTimersByTimeAsync( 2000 );
				expect( companion.hidden ).toBe( true );
				expect( flights() ).toHaveLength( 1 );
			}
		);

		it( 'shows every Direct section at once when the host completes', async () => {
			compose( { early: true } );
			send( { type: 'config', active: true, generating: false, complete: true, early: true } );
			await vi.advanceTimersByTimeAsync( 3000 );
			expect( flights() ).toHaveLength( 0 );
			expect(
				Array.from( document.querySelectorAll< HTMLElement >( '.preview-page' ) ).every(
					( element ) => ! element.hidden
				)
			).toBe( true );
			expect( roots[ 1 ].querySelector< HTMLElement >( '#events' )!.style.visibility ).toBe( '' );
		} );
	} );

	async function showcaseWithStory() {
		send( {
			type: 'render',
			route: '/',
			revision: 1,
			ready: true,
			documentId: assetId( 1 ),
			title: 'Home',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		send( { type: 'config', active: true, generating: true, complete: false } );
		send( {
			type: 'render',
			route: '/story/',
			revision: 1,
			ready: true,
			documentId: assetId( 2 ),
			title: 'Story',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		await vi.advanceTimersByTimeAsync( 5000 );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation ).toBe(
			'showcase'
		);
	}

	function tourMessages() {
		return port.postMessage.mock.calls
			.map( ( [ message ] ) => message )
			.filter( ( message ) => message.type === 'tour' );
	}

	const finalPages = [
		{ route: '/', epoch: '1:1', documentId: assetId( 1 ) },
		{ route: '/story/', epoch: '1:1', documentId: assetId( 2 ) },
	];
	const finishing = {
		type: 'config',
		active: true,
		generating: false,
		complete: false,
		finishing: true,
	};

	it( 'drops the chip highlight when the user scrolls away', async () => {
		await showcaseWithStory();
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		send( { type: 'focus', route: '/story/' } );
		expect( scene.classList.contains( 'is-touring' ) ).toBe( true );
		expect( tourMessages().pop() ).toMatchObject( { title: 'Story' } );
		document.querySelector( '.preview-viewport' )!.dispatchEvent( new Event( 'wheel' ) );
		expect( scene.classList.contains( 'is-touring' ) ).toBe( false );
		expect( tourMessages().pop() ).toMatchObject( { title: null } );
	} );

	it( 'walks the homepage once, back to its top, and then stops for good', async () => {
		await showcaseWithStory();
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		const viewport = document.querySelector< HTMLElement >( '.preview-viewport' )!;
		// A 10 px viewport over a tall scene leaves the homepage room to read down.
		Object.defineProperty( viewport, 'clientHeight', { configurable: true, value: 10 } );
		Object.defineProperty( scene, 'offsetHeight', { configurable: true, value: 4000 } );
		const writes: number[] = [];
		let scrollTop = 0;
		Object.defineProperty( viewport, 'scrollTop', {
			configurable: true,
			get: () => scrollTop,
			set: ( value: number ) => {
				scrollTop = value;
				writes.push( value );
			},
		} );
		send( { type: 'focus', route: '/story/' } );
		writes.length = 0;
		send( { ...finishing, finalPages } );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( scene.classList.contains( 'is-touring' ) ).toBe( true );
		expect( tourMessages().pop() ).toMatchObject( { title: 'Home' } );
		const walked = tourMessages().length;
		send( { ...finishing, finalPages } );
		await vi.advanceTimersByTimeAsync( 7000 );
		expect( scene.classList.contains( 'is-touring' ) ).toBe( false );
		expect( Math.max( ...writes ) ).toBeGreaterThan( 0 );
		expect( writes.at( -1 ) ).toBe( 0 );
		const settled = writes.length;
		// Past the chip timer, the user's resume timer and several idle lulls.
		viewport.dispatchEvent( new Event( 'wheel' ) );
		await vi.advanceTimersByTimeAsync( 30000 );
		expect( scene.classList.contains( 'is-touring' ) ).toBe( false );
		expect( writes ).toHaveLength( settled );
		const later = tourMessages().slice( walked );
		expect( later.map( ( message ) => message.title ) ).toEqual( [ null ] );
	} );

	it( 'releases buffered companion pages for the walk when the host is finishing without a ready homepage', async () => {
		send( {
			type: 'render',
			route: '/',
			revision: 1,
			title: 'Home',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		send( { type: 'config', active: true, generating: true, complete: false } );
		send( {
			type: 'render',
			route: '/story/',
			revision: 1,
			title: 'Story',
			epoch: '1:1',
			html: preparePreviewDocument( first )!.html,
		} );
		await vi.advanceTimersByTimeAsync( 3000 );
		const story = document.querySelectorAll< HTMLElement >( '.preview-page' )[ 1 ];
		expect( story.hidden ).toBe( true );
		send( { type: 'config', active: true, generating: true, complete: false, finishing: true } );
		await vi.advanceTimersByTimeAsync( 6000 );
		expect( story.hidden ).toBe( false );
		expect( document.querySelector< HTMLElement >( '.preview-scene' )!.dataset.presentation ).toBe(
			'showcase'
		);
	} );

	it( 'keeps final pages still through idle time and finishing until generation completes', async () => {
		await showcaseWithStory();
		await vi.advanceTimersByTimeAsync( 12000 );
		send( finishing );
		await vi.advanceTimersByTimeAsync( 12000 );
		expect( tourMessages() ).toHaveLength( 0 );
		send( { ...finishing, finalPages } );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( tourMessages().map( ( message ) => message.title ) ).toEqual( [ 'Home' ] );
	} );

	it( 'cancels a scheduled tour if generation resumes or the site goes live', async () => {
		await showcaseWithStory();
		send( { ...finishing, finalPages } );
		await vi.advanceTimersByTimeAsync( 300 );
		send( { ...finishing, generating: true, finishing: false } );
		await vi.advanceTimersByTimeAsync( 12000 );
		expect( tourMessages() ).toHaveLength( 0 );
		send( { ...finishing, finalPages } );
		await vi.advanceTimersByTimeAsync( 300 );
		send( { ...finishing, finalPages, complete: true } );
		await vi.advanceTimersByTimeAsync( 12000 );
		expect( tourMessages() ).toHaveLength( 0 );
	} );

	it( 'waits for the last Direct document to render before zooming or scrolling', async () => {
		const config = { ...finishing, early: true };
		const page = (
			index: number,
			revision: number,
			ready: boolean,
			documentId = finalPages[ index ].documentId
		) =>
			send( {
				type: 'render',
				...finalPages[ index ],
				documentId,
				title: index ? 'Story' : 'Home',
				revision,
				ready,
				html: preparePreviewDocument( first )!.html,
			} );
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		send( config );
		send( { type: 'routes', routes: [ '/', '/story/' ] } );
		page( 0, 1, true );
		await vi.advanceTimersByTimeAsync( 9000 );
		expect( scene.dataset.presentation ).toBe( 'building' );
		send( { ...config, finalPages } );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( tourMessages() ).toHaveLength( 0 );
		page( 1, 1, true, assetId( 3 ) );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( tourMessages() ).toHaveLength( 0 );
		page( 1, 2, false );
		await vi.advanceTimersByTimeAsync( 2000 );
		expect( tourMessages() ).toHaveLength( 0 );
		expect( scene.dataset.presentation ).toBe( 'building' );
		expect( animate.mock.contexts ).not.toContain( document.querySelector( '.preview-page' ) );
		page( 1, 3, true );
		await vi.advanceTimersByTimeAsync( 15000 );
		expect( tourMessages().map( ( message ) => message.title ) ).toEqual( [ 'Home', null ] );
	} );

	it( 'keeps a finished starter dealt as cards, without a tour', async () => {
		const config = { ...finishing, starter: true };
		const scene = document.querySelector< HTMLElement >( '.preview-scene' )!;
		send( config );
		send( { type: 'routes', routes: [ '/', '/story/' ] } );
		finalPages.forEach( ( reference, index ) =>
			send( {
				type: 'render',
				...reference,
				title: index ? 'Story' : 'Home',
				revision: 1,
				ready: true,
				html: preparePreviewDocument( first )!.html,
			} )
		);
		send( { ...config, finalPages } );
		await vi.advanceTimersByTimeAsync( 15000 );
		expect( scene ).toHaveClass( 'is-deck' );
		expect( scene.dataset.presentation ).toBe( 'building' );
		send( { ...config, finalPages, complete: true, generating: false, finishing: false } );
		await vi.advanceTimersByTimeAsync( 15000 );
		expect( scene ).toHaveClass( 'is-deck' );
		expect( scene.dataset.presentation ).toBe( 'building' );
		expect( tourMessages() ).toHaveLength( 0 );
	} );

	it( 'does not scroll to an offscreen photo that loads during generation', async () => {
		const viewport = document.querySelector< HTMLElement >( '.preview-viewport' )!;
		const scene = document.querySelector( '.preview-scene' )!;
		Object.defineProperty( scene, 'offsetHeight', { configurable: true, value: 4000 } );
		send( { type: 'config', active: true, generating: true, complete: false, early: true } );
		send( {
			type: 'render',
			route: '/',
			epoch: '1:1',
			revision: 1,
			title: 'Home',
			html: preparePreviewDocument( first )!.html.replace(
				'</section>',
				`<img data-preview-image="${ assetId( 1 ) }"></section>`
			),
		} );
		await vi.advanceTimersByTimeAsync( 4000 );
		const image = roots[ 0 ].querySelector( 'img' )!;
		Object.defineProperty( image, 'naturalWidth', { value: 400 } );
		vi.spyOn( image, 'getBoundingClientRect' ).mockReturnValue( {
			...image.getBoundingClientRect(),
			top: 1500,
			bottom: 1800,
		} );
		image.dispatchEvent( new Event( 'load' ) );
		await vi.advanceTimersByTimeAsync( 1000 );
		expect( image ).toHaveAttribute( 'data-preview-loaded' );
		expect( viewport.scrollTop ).toBe( 0 );
	} );
} );
