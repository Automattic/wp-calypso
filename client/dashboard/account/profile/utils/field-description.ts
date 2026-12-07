import type { NormalizedField } from '@wordpress/dataviews';

/**
 * Passes a field's description to a `@wordpress/ui` control the way DataForm does: `description` only
 * takes plain text, so one with a link or a button goes in `details`.
 */
export function getDescriptionProps< Item >( {
	description,
}: Pick< NormalizedField< Item >, 'description' > ) {
	return typeof description === 'string' ? { description } : { details: description };
}
