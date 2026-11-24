const SCOPE = ':where(.editor-styles-wrapper)';

export type SiteStyle = { css: string; isGlobalStyles?: boolean };

function splitSelectors( selectorText: string ) {
	const selectors = [];
	let depth = 0;
	let start = 0;
	for ( let i = 0; i < selectorText.length; i++ ) {
		const char = selectorText[ i ];
		if ( char === '(' || char === '[' ) {
			depth++;
		} else if ( char === ')' || char === ']' ) {
			depth--;
		} else if ( char === ',' && depth === 0 ) {
			selectors.push( selectorText.slice( start, i ) );
			start = i + 1;
		}
	}
	selectors.push( selectorText.slice( start ) );
	return selectors.map( ( selector ) => selector.trim() );
}

function scopeSelector( selector: string ) {
	if ( selector.includes( '.editor-styles-wrapper' ) ) {
		return selector;
	}
	if ( /^(html|body|:root)(?![\w-])/.test( selector ) ) {
		return selector.replace( /^(html|body|:root)/, SCOPE );
	}
	return `${ SCOPE } ${ selector }`;
}

function scopeRules( rules: CSSRuleList ) {
	for ( const rule of Array.from( rules ) ) {
		if ( rule instanceof CSSStyleRule ) {
			rule.selectorText = splitSelectors( rule.selectorText ).map( scopeSelector ).join( ', ' );
		} else if ( rule instanceof CSSGroupingRule ) {
			scopeRules( rule.cssRules );
		}
	}
}

export function scopeStyles( css: string ) {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync( css );
	scopeRules( sheet.cssRules );
	return Array.from( sheet.cssRules, ( rule ) => rule.cssText ).join( '\n' );
}

function appendHtml( html: string, selector: string ) {
	const loads: Promise< unknown >[] = [];
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	for ( const node of template.content.querySelectorAll( selector ) ) {
		if ( node instanceof HTMLStyleElement ) {
			const style = document.createElement( 'style' );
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
	styles?: SiteStyle[];
	assets_styles?: string;
	font_faces_html?: string;
} ) {
	const loaded = appendHtml( config.assets_styles ?? '', 'link[rel="stylesheet"], style' );
	appendHtml( config.font_faces_html ?? '', 'style' );
	for ( const { css } of config.styles ?? [] ) {
		if ( ! css ) {
			continue;
		}
		const style = document.createElement( 'style' );
		style.textContent = scopeStyles( css );
		document.head.append( style );
	}
	await loaded;
	await new Promise( ( resolve ) => requestAnimationFrame( resolve ) );
	await document.fonts?.ready;
}
