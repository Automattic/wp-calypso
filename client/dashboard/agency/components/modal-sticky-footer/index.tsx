import { Stack } from '@wordpress/ui';
import type { ReactNode } from 'react';

import './style.scss';

/**
 * A footer that stays in view at the bottom of a `Modal` while its content scrolls. Render it
 * as the modal's last child.
 */
export default function ModalStickyFooter( { children }: { children: ReactNode } ) {
	return (
		<Stack direction="column" gap="lg" align="stretch" className="agency-modal-sticky-footer">
			{ children }
		</Stack>
	);
}
