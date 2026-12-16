import { useEffect, useState } from 'react';
import { listen } from './events';

export function useShortcutsPopoverOpen() {
	const [ open, setOpen ] = useState( false );
	useEffect(
		() =>
			listen( {
				CLOSE_SHORTCUTS_POPOVER: [ () => setOpen( false ) ],
				TOGGLE_SHORTCUTS_POPOVER: [ () => setOpen( ( value ) => ! value ) ],
			} ),
		[]
	);
	return open;
}
