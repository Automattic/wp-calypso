import { isAutomatticianQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { VisuallyHidden } from '@wordpress/components';
import { Badge } from '@wordpress/ui';

/**
 * Marks UI that only Automatticians can see, such as a feature still gated to them, so they
 * don't assume customers see it too. Renders nothing for anyone else, or while that is unknown.
 *
 * Its text is left untranslated on purpose: only Automatticians ever see it.
 */
export function InternalOnlyBadge() {
	const { data: isAutomattician } = useQuery( isAutomatticianQuery() );

	if ( isAutomattician !== true ) {
		return null;
	}

	return (
		<>
			<Badge intent="informational" title="Only visible to Automatticians" aria-hidden="true">
				A8C
			</Badge>
			<VisuallyHidden as="span">(only visible to Automatticians)</VisuallyHidden>
		</>
	);
}
