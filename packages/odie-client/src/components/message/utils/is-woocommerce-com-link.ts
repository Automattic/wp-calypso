const isWooCommerceComLink = ( href: string ) =>
	/^https?:\/\/(?:[\w-]+\.)*woocommerce\.com(?:[/?#:]|$)/i.test( href );

const isWooCommerceComDocLink = ( href: string ) =>
	/^https?:\/\/(?:www\.)?woocommerce\.com\/document\/[^/?#]/i.test( href );

/**
 * Whether the Help Center runs on WooCommerce.com, its staging site or a local copy
 * (`woocommerce.test`). Only there do chat links open in a new tab: everywhere else they behave
 * as before.
 */
export const isOnWooCommerceCom = () =>
	/(?:^|\.)woocommerce\.(?:com|test)$/i.test( window.location.hostname );

/**
 * Whether a link is a WooCommerce.com doc that the article view can show. Only on WooCommerce.com,
 * where the docs load from its own REST API.
 */
export const isWooDocForArticleView = ( href: string ) =>
	isOnWooCommerceCom() && isWooCommerceComDocLink( href );

/**
 * Whether a link must open in a new tab because, on WooCommerce.com, it would otherwise replace the
 * page the chat is on: its pages that aren't docs, such as product pages.
 */
export const isWooPageForNewTab = ( href: string ) =>
	isOnWooCommerceCom() && isWooCommerceComLink( href ) && ! isWooCommerceComDocLink( href );
