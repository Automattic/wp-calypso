import { __ } from '@wordpress/i18n';
import { help } from '@wordpress/icons';
import { Button, Icon, Popover, VisuallyHidden } from '@wordpress/ui';
import type { ComponentProps, ReactNode } from 'react';

import './style.scss';

interface InfotipProps {
	/**
	 * Names the icon and the popover for screen readers.
	 */
	label?: string;
	/**
	 * The icon that opens the popover.
	 */
	icon?: ComponentProps< typeof Icon >[ 'icon' ];
	/**
	 * What the popover shows: text, links or anything else.
	 */
	children: ReactNode;
}

/**
 * An icon that opens a popover on hover, tap, click or Enter, to explain what's next to it. Unlike
 * a tooltip, touch screens and screen readers get its content.
 *
 * To explain why a button is disabled, put the icon by the button's label or heading, not on the
 * button: nobody presses a disabled button to find out more.
 */
export function Infotip( {
	label = __( 'More information' ),
	icon = help,
	children,
}: InfotipProps ) {
	return (
		<Popover.Root>
			<Popover.Trigger
				openOnHover
				delay={ 200 }
				closeDelay={ 200 }
				aria-label={ label }
				className="dashboard-infotip"
				render={ <Button variant="unstyled" /> }
			>
				<Icon icon={ icon } size={ 20 } />
			</Popover.Trigger>
			<Popover.Popup className="dashboard-infotip__popup">
				<Popover.Arrow />
				<VisuallyHidden render={ <Popover.Title /> }>{ label }</VisuallyHidden>
				<Popover.Description render={ <div /> }>{ children }</Popover.Description>
			</Popover.Popup>
		</Popover.Root>
	);
}
