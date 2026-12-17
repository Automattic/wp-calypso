import { Link as UILink } from '@wordpress/ui';
import { titleFieldTextOverflowStyles } from '../site-name';
import { Text } from '../text';
import type { Site } from '@automattic/api-core';

export function URL( { site, value }: { site: Site; value: string } ) {
	return site.is_deleted ? (
		<Text variant="muted" style={ titleFieldTextOverflowStyles }>
			{ value }
		</Text>
	) : (
		<UILink
			openInNewTab
			className="dataviews-url-field"
			style={ titleFieldTextOverflowStyles }
			href={ site.URL }
		>
			{ value }
		</UILink>
	);
}
