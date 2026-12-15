/**
 * Returns the link if it is a WordPress.com support doc, which is all a site or a URL can open.
 */
export function getSupportDocLink( link?: string | null ): string | undefined {
	if ( ! link ) {
		return undefined;
	}

	try {
		const { protocol, hostname, pathname, href } = new URL( link );
		const isSupportDoc =
			protocol === 'https:' &&
			( hostname.endsWith( '.support.wordpress.com' ) ||
				( hostname === 'wordpress.com' && /^\/([a-z-]+\/)?support\//.test( pathname ) ) );

		return isSupportDoc ? href : undefined;
	} catch {
		return undefined;
	}
}
