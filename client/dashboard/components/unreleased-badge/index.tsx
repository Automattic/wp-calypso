import config from '@automattic/calypso-config';
import { VisuallyHidden } from '@wordpress/components';
import { Badge } from '@wordpress/ui';

/**
 * Marks a feature whose feature flag is on in development, horizon or staging but still off in
 * production, so it isn't mistaken for one users already have. Remove it when the flag is turned
 * on in production. It never renders in production, in case the feature shows there anyway.
 *
 * Its text is left untranslated on purpose: users never see it.
 */
export function UnreleasedBadge() {
	if ( String( config( 'env_id' ) ).endsWith( 'production' ) ) {
		return null;
	}

	return (
		<>
			<Badge intent="informational" title="Not enabled in production" aria-hidden="true">
				Unreleased
			</Badge>
			<VisuallyHidden as="span">(unreleased, not enabled in production)</VisuallyHidden>
		</>
	);
}
