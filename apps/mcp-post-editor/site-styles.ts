const SITE_STYLE_ATTR = 'data-mcp-site-style';

function appendHtml( html: string, selector: string ) {
	const loads: Promise< unknown >[] = [];
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	for ( const node of template.content.querySelectorAll( selector ) ) {
		if ( node instanceof HTMLStyleElement ) {
			const style = document.createElement( 'style' );
			style.setAttribute( SITE_STYLE_ATTR, 'true' );
			style.textContent = node.textContent;
			document.head.append( style );
			continue;
		}
		const rawHref = node.getAttribute( 'href' ) ?? '';
		let href: URL;
		try {
			href = new URL( rawHref.startsWith( '//' ) ? `https:${ rawHref }` : rawHref );
		} catch {
			continue;
		}
		if ( href.protocol !== 'http:' && href.protocol !== 'https:' ) {
			continue;
		}
		const link = document.createElement( 'link' );
		link.rel = 'stylesheet';
		link.setAttribute( SITE_STYLE_ATTR, 'true' );
		link.href = href.href;
		const media = node.getAttribute( 'media' );
		if ( media ) {
			link.media = media;
		}
		loads.push(
			new Promise( ( resolve ) => {
				link.onload = link.onerror = resolve;
			} )
		);
		document.head.append( link );
	}
	return Promise.all( loads );
}

export async function applySiteStyles( config: {
	assets_styles?: string;
	font_faces_html?: string;
} ) {
	document.head.querySelectorAll( `[${ SITE_STYLE_ATTR }]` ).forEach( ( node ) => node.remove() );
	const loaded = appendHtml( config.assets_styles ?? '', 'link[rel="stylesheet"], style' );
	appendHtml( config.font_faces_html ?? '', 'style' );
	await loaded;
	await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
	await document.fonts?.ready;
}
