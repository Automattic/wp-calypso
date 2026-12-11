import { __experimentalVStack as VStack } from '@wordpress/components';
import type { ReactNode } from 'react';

import './style.scss';

/**
 * A footer that stays in view at the bottom of a `Modal` while its content scrolls. Render it
 * as the modal's last child.
 */
export default function ModalStickyFooter( { children }: { children: ReactNode } ) {
	return (
		<VStack className="agency-modal-sticky-footer" alignment="stretch" spacing={ 4 }>
			{ children }
		</VStack>
	);
}
