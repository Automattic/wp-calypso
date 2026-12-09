import { __, sprintf } from '@wordpress/i18n';

type HastNode = {
	type: string;
	tagName?: string;
	value?: string;
	properties?: Record< string, unknown >;
	children?: HastNode[];
};

/**
 * Rehype plugin: replaces each image with a link to it, labelled with its alt text, so the
 * image only loads when the user opens it. An image that is already inside a link becomes
 * the label alone, because a link can't contain another link.
 */
export const replaceImagesWithLinks = () => ( tree: HastNode ) => {
	const visit = ( node: HastNode, link: HastNode | undefined ) => {
		if ( ! node.children ) {
			return;
		}
		node.children = node.children.map( ( child ) => {
			if ( child.type !== 'element' || child.tagName !== 'img' ) {
				visit( child, child.tagName === 'a' ? child : link );
				return child;
			}

			const { alt, src } = child.properties ?? {};
			const label: HastNode = {
				type: 'text',
				value:
					typeof alt === 'string' && alt
						? sprintf(
								/* translators: %s is the description of an image. The text links to the image. */
								__( '[Image: %s]', __i18n_text_domain__ ),
								alt
							)
						: /* translators: Stands in for an image that has no description. The text links to the image. */
							__( '[Image]', __i18n_text_domain__ ),
			};
			if ( link ) {
				link.properties = { ...link.properties, target: '_blank' };
				return label;
			}
			if ( typeof src !== 'string' || ! src ) {
				return label;
			}
			return {
				type: 'element',
				tagName: 'a',
				properties: { href: src, target: '_blank' },
				children: [ label ],
			};
		} );
	};
	visit( tree, undefined );
};
