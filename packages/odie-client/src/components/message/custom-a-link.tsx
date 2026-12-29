import { isThisASupportArticleLink } from '@automattic/urls';
import { VisuallyHidden } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import clsx from 'clsx';
import { Children, isValidElement, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOdieAssistantContext } from '../../context';
import { uriTransformer } from './uri-transformer';
import { isOnWooCommerceCom, isWooDocForArticleView } from './utils/is-woocommerce-com-link';

// This component will be extended in the future to support other types of links.
// For now, it only supports prompt:// links. But in the future might be more protocols like:
// - navigate:// to navigate within calypso
// - choice:// to send a message to the bot based on the user's choice
// - confirm:// to send a message to the bot based on the user's confirmation
// - etc.
const CustomALink = ( {
	href,
	children,
	inline = true,
	target = '_self',
}: {
	href?: string;
	children?: React.ReactNode;
	inline?: boolean;
	target?: string;
} ) => {
	const { trackEvent } = useOdieAssistantContext();
	const navigate = useNavigate();

	const transformedHref = useMemo( () => uriTransformer( href ?? '' ), [ href ] );

	const wrapsImage = Children.toArray( children ).some(
		( child ) => isValidElement( child ) && child.type === 'img'
	);
	const isWooDoc = isWooDocForArticleView( transformedHref );
	const isSupportArticleLink = isWooDoc || isThisASupportArticleLink( transformedHref );
	// On WooCommerce.com, a link that opens in the same tab replaces the page the chat is on, so web
	// links open in a new tab there. Support articles keep the article view.
	const opensInNewTab =
		isOnWooCommerceCom() && /^https?:\/\//.test( transformedHref ) && ! isSupportArticleLink;
	const effectiveTarget = wrapsImage || opensInNewTab ? '_blank' : target;

	// A `blob:` link is a file the user just sent, held by the browser. Save it under its name
	// rather than open it in place of the page.
	const downloadName =
		transformedHref.startsWith( 'blob:' ) && ! wrapsImage
			? Children.toArray( children )
					.filter( ( child ) => typeof child === 'string' )
					.join( '' )
			: undefined;

	const classNames = clsx( 'odie-sources', {
		'odie-sources-inline': inline,
	} );

	return (
		<span className={ classNames }>
			<a
				className="odie-sources-link"
				href={ transformedHref }
				target={ effectiveTarget }
				rel="noopener noreferrer"
				download={ downloadName }
				onClick={ ( e ) => {
					// Open support article links in the Help Center.
					if ( isSupportArticleLink ) {
						// Encoded, so the article view gets the section a Woo doc link points to.
						const articleLink = isWooDoc ? encodeURIComponent( transformedHref ) : transformedHref;
						navigate( `/post?link=${ articleLink }` );
						e.preventDefault();
					}
					trackEvent( 'chat_message_action_click', {
						action: 'link',
						in_chat_view: false,
						href: transformedHref,
					} );
				} }
			>
				{ children }
				{ opensInNewTab && ! wrapsImage && (
					<VisuallyHidden as="span">
						{
							/* translators: accessibility text */
							__( '(opens in a new tab)', __i18n_text_domain__ )
						}
					</VisuallyHidden>
				) }
			</a>
		</span>
	);
};

export default CustomALink;
