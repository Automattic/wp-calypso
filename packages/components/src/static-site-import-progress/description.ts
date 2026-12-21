import { getStaticSiteImportHost } from '@automattic/api-core';
import { __, sprintf } from '@wordpress/i18n';

/** What the move is doing, for the line under "Copying your site". */
export function getStaticSiteImportDescription( from: string | undefined, isPreview: boolean ) {
	const sourceHost = getStaticSiteImportHost( from );
	if ( isPreview ) {
		return sourceHost
			? sprintf(
					/* translators: %s: the domain of the site being copied, e.g. example.com. */
					__(
						'We’re copying %s into a private preview on WordPress.com. Your current site stays live and unchanged.'
					),
					sourceHost
				)
			: __(
					'We’re copying your site into a private preview on WordPress.com. Your current site stays live and unchanged.'
				);
	}
	return sourceHost
		? sprintf(
				/* translators: %s: the domain of the site being copied, e.g. example.com. */
				__(
					'We’re copying %s onto your WordPress.com site. Your current site stays live and unchanged.'
				),
				sourceHost
			)
		: __(
				'We’re copying your site onto your WordPress.com site. Your current site stays live and unchanged.'
			);
}
