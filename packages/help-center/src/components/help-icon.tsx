import { useSelect } from '@wordpress/data';
import { forwardRef } from 'react';
import { HELP_CENTER_STORE } from '../stores';
import HelpIconImage from './help-icon-image';
import type { HelpCenterSelect } from '@automattic/data-stores';

type CoreDataPlaceholder = {
	hasFinishedResolution: ( ...args: unknown[] ) => boolean;
};

const HelpIcon = forwardRef< SVGSVGElement >( function HelpIcon( _, ref ) {
	const { unreadCount, doneLoading } = useSelect(
		( select ) => ( {
			unreadCount: ( select( HELP_CENTER_STORE ) as HelpCenterSelect ).getUnreadCount(),
			doneLoading: ( select( 'core/data' ) as CoreDataPlaceholder ).hasFinishedResolution(
				HELP_CENTER_STORE,
				[]
			),
		} ),
		[]
	);

	return <HelpIconImage ref={ ref } hasNewItems={ doneLoading || unreadCount > 0 } />;
} );

export default HelpIcon;
