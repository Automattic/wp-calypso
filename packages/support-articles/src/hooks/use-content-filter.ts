import { isSameOrigin } from '@automattic/calypso-url';
import { HelpCenter } from '@automattic/data-stores';
import { isWooDocForArticleView } from '@automattic/odie-client';
import { isThisASupportArticleLink } from '@automattic/urls';
import { useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { useEffect, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { useNavigate, useSearchParams } from 'react-router-dom';

const HELP_CENTER_STORE = HelpCenter.register();

function canParse( url: string, baseUrl?: string ): URL | false {
	try {
		return new URL( url, baseUrl );
	} catch {
		return false;
	}
}

/**
 * Temporary: the Odie backend returns links with no protocol.
 * This function ensures that the link has a protocol.
 * @param url - The URL to parse.
 * @param baseUrl - The base URL to use for parsing.
 * @returns The parsed URL or null if the URL is invalid.
 * @todo Remove this function when the Odie backend is updated.
 */
function ensureProtocolAndParse( url: string, baseUrl?: string ) {
	return canParse( url, baseUrl ) || canParse( 'https://' + url, baseUrl );
}

export const useContentFilter = (
	node: HTMLDivElement | null,
	currentSiteDomain: string,
	/**
	 * Set where a link can't load in place of the page, as on the Help Center's own page.
	 */
	openLinksInNewTab = false
) => {
	const navigate = useNavigate();
	const [ searchParams ] = useSearchParams();
	const link = searchParams.get( 'link' ) || '';
	const { setIsMinimized } = useDispatch( HELP_CENTER_STORE );
	const isDesktop = useViewportMatch( 'medium' );

	const filters = useMemo(
		() => [
			/**
			 * In a WooCommerce.com doc, make links to other docs open within the Help Center.
			 */
			{
				pattern: 'a[href]',
				action: ( element: HTMLAnchorElement ) => {
					const page = isWooDocForArticleView( link ) && canParse( link );
					const target = page && canParse( element.getAttribute( 'href' ) as string, link );
					if ( ! target ) {
						return;
					}

					// A linked image opens its full-size file, which would replace the page.
					const image = element.querySelector( 'img' );
					if ( image ) {
						element.replaceWith( image );
						return;
					}

					// The jump-to filter below handles links to a section of this doc.
					if ( target.hash && target.origin + target.pathname === page.origin + page.pathname ) {
						element.setAttribute( 'href', target.hash );
						element.removeAttribute( 'target' );
						return;
					}

					element.setAttribute( 'href', target.href );
					if ( isWooDocForArticleView( target.href ) ) {
						element.removeAttribute( 'target' );
						element.onclick = ( event: Event ) => {
							event.preventDefault();
							navigate( `/post?link=${ encodeURIComponent( target.href ) }` );
						};
					}
				},
			},

			/**
			 * In a WooCommerce.com doc, make videos play and fit the page. Wistia's need its script,
			 * which doesn't run here, so show the same video in Wistia's own frame.
			 */
			{
				pattern: '.wistia_embed, wistia-player, iframe.youtube-player',
				action: ( element: HTMLElement ) => {
					if (
						! isWooDocForArticleView( link ) ||
						element.matches( '.wp-block-embed__wrapper > iframe' )
					) {
						return;
					}

					let frame = element;
					if ( element.tagName !== 'IFRAME' ) {
						const id =
							element.getAttribute( 'media-id' ) ??
							element.className.match( /\bwistia_async_(\w+)/ )?.[ 1 ];
						if ( ! id ) {
							return;
						}
						frame = document.createElement( 'iframe' );
						frame.setAttribute(
							'src',
							`https://fast.wistia.net/embed/iframe/${ encodeURIComponent( id ) }?dnt=1`
						);
						frame.setAttribute( 'title', __( 'Video', 'help-center' ) );
						frame.setAttribute( 'allow', 'autoplay; fullscreen' );
						frame.setAttribute( 'allowfullscreen', '' );
						frame.setAttribute( 'loading', 'lazy' );
						frame.style.border = '0';
					}

					// The wrapper's styles size the frame. Boxes of the video's own would add to its height.
					const embed = element.closest( '.wp-block-embed__wrapper' );
					if ( embed ) {
						embed.replaceChildren( frame );
						return;
					}
					const wrapper = document.createElement( 'div' );
					wrapper.className = 'wp-block-embed__wrapper';
					( element.closest( '.wistia_responsive_padding' ) ?? element ).replaceWith( wrapper );
					wrapper.append( frame );
				},
			},

			/**
			 * Make support article links open within the Help Center.
			 */
			{
				pattern: 'a[href*="wordpress.com"], a[href^="/"]',
				action: ( element: HTMLAnchorElement ) => {
					const href = element.getAttribute( 'href' ) as string;
					if ( ! href.startsWith( '/' ) && ! isThisASupportArticleLink( href ) ) {
						return;
					}

					// Remove links from the image.
					const image = element.querySelector( 'img' );
					if ( image ) {
						element.parentNode?.replaceChild( image, element );
					}

					// Make the href absolute to the support guide.
					if ( href.startsWith( '/' ) ) {
						element.setAttribute( 'href', new URL( href, link ).href );
					}

					// /support/contact is a landing page, not a doc — its layout
					// breaks inside the Help Center. Route to Odie instead.
					const parsed = canParse( element.href );
					if ( parsed && /^(?:\/\w\w)?\/support\/contact\/?$/.test( parsed.pathname ) ) {
						element.onclick = ( event: Event ) => {
							event.preventDefault();
							navigate( '/odie' );
						};
						return;
					}

					element.onclick = ( event: Event ) => {
						event.preventDefault();

						navigate( `/post?link=${ element.href }` );
					};
				},
			},

			{
				pattern: 'a[href*="wordpress.com/plans/"], a[href^="/"]',
				action: ( element: HTMLAnchorElement ) => {
					const href = element.getAttribute( 'href' ) as string;

					if ( currentSiteDomain ) {
						element.setAttribute( 'href', new URL( `${ href + currentSiteDomain }` ).href );
					}
				},
			},

			/**
			 * Fix table of content jump-to links.
			 */
			{
				pattern: '.toc-parent-list a, a[href^="#"]',
				action: ( element: HTMLAnchorElement ) => {
					const hash = element.hash;
					const url = ensureProtocolAndParse( hash, link );

					if ( ! url ) {
						// disable the faulty link.
						element.removeAttribute( 'href' );
						return;
					}

					element.setAttribute( 'href', url?.href );
					element.onclick = ( event: Event ) => {
						event.preventDefault();
						// We need to use CSS.escape since we can have non latin chars in the hash
						const target = node?.querySelector( `#${ CSS.escape( hash.slice( 1 ) ) }` );
						if ( target instanceof HTMLElement ) {
							target.setAttribute( 'tabindex', '-1' );
							target.focus( {
								// Let scrollIntoView handle the scrolling.
								// The scroll of focus is a bit buggy in Safari.
								preventScroll: true,
							} );
							target.scrollIntoView( { behavior: 'smooth' } );
						}
					};
				},
			},
			/**
			 * Fix width of VideoPress embeds.
			 */
			{
				pattern: 'iframe[data-wpcom-embed-url*="videopress.com"]',
				action: ( element: HTMLElement ) => {
					const parent = element.parentNode;
					if ( parent ) {
						const width = parseFloat( element.getAttribute( 'width' ) ?? '' );
						const height = parseFloat( element.getAttribute( 'height' ) ?? '' );

						const parentStyle = getComputedStyle( parent as Element );
						const parentWidth = parseFloat( parentStyle.width );
						const preferredHeight = ( height / width ) * parentWidth;

						element.setAttribute( 'width', String( parentWidth ) );
						element.setAttribute( 'height', String( preferredHeight ) );
					}
				},
			},
			/**
			 * Where a link can't load in place of the page, make it open in a new tab.
			 */
			{
				pattern: 'a[href]:not([target="_blank"])',
				action: ( element: HTMLAnchorElement ) => {
					// Links the filters above open here keep doing so; `mailto:` and such load no page.
					if ( openLinksInNewTab && ! element.onclick && /^https?:$/.test( element.protocol ) ) {
						element.setAttribute( 'target', '_blank' );
					}
				},
			},
			/**
			 * Add external link icons to links that open in new tabs.
			 */
			{
				pattern: 'a[target="_blank"]',
				action: ( element: HTMLAnchorElement ) => {
					const href = element.getAttribute( 'href' ) as string;

					if ( ! canParse( href ) ) {
						return;
					}
					// Skip support articles
					if ( href && isThisASupportArticleLink( href ) ) {
						return;
					}

					// Support sites add `target="_blank"` to Calypso links.
					// We should remove that in the context of Calypso.
					if ( isSameOrigin( href ) && ! openLinksInNewTab ) {
						element.removeAttribute( 'target' );
						// On mobile, clicking a local link in the Help Center means the user wants to
						// interact with that linked page, the Help Center should tuck itself away
						// to make the page accessible, because the screen doesn't fit both.
						if ( ! isDesktop ) {
							element.addEventListener( 'click', () => setIsMinimized( true ) );
						}
						return;
					}

					// Create external link icon SVG
					const icon = document.createElementNS( 'http://www.w3.org/2000/svg', 'svg' );
					icon.setAttribute( 'class', 'help-center-external-link-icon' );
					icon.setAttribute( 'width', '16' );
					icon.setAttribute( 'height', '16' );
					icon.setAttribute( 'viewBox', '0 0 24 24' );
					icon.setAttribute( 'aria-hidden', 'true' );

					const path = document.createElementNS( 'http://www.w3.org/2000/svg', 'path' );
					path.setAttribute(
						'd',
						'M18.2 17c0 .7-.6 1.2-1.2 1.2H7c-.7 0-1.2-.6-1.2-1.2V7c0-.7.6-1.2 1.2-1.2h3.2V4.2H7C5.5 4.2 4.2 5.5 4.2 7v10c0 1.5 1.2 2.8 2.8 2.8h10c1.5 0 2.8-1.2 2.8-2.8v-3.6h-1.5V17zM14.9 3v1.5h3.7l-6.4 6.4 1.1 1.1 6.4-6.4v3.7h1.5V3h-6.3z'
					);
					icon.appendChild( path );

					// Add screen reader text for accessibility
					const srText = document.createElement( 'span' );
					srText.className = 'screen-reader-text';
					srText.textContent = ` (${ __( 'opens in a new tab', 'help-center' ) })`;

					// Append icon and screen reader text to the link
					element.appendChild( icon );
					element.appendChild( srText );
				},
			},
		],
		[ navigate, link, node, currentSiteDomain, setIsMinimized, isDesktop, openLinksInNewTab ]
	);

	useEffect( () => {
		if ( node ) {
			filters.forEach( ( { pattern, action } ) => {
				( node.querySelectorAll( pattern ) as NodeListOf< HTMLAnchorElement > ).forEach(
					( element ) => {
						action( element );
					}
				);
			} );
		}
	}, [ node, filters ] );
};
