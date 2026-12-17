import { __ } from '@wordpress/i18n';
import { help } from '@wordpress/icons';
import { Icon, Popover, VisuallyHidden } from '@wordpress/ui';
import { clsx } from 'clsx';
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
	 * What the popover shows: text, links or anything else. Line breaks in a string are kept.
	 */
	children: ReactNode;
	className?: string;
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
	className,
}: InfotipProps ) {
	return (
		<Popover.Root>
			<Popover.Trigger
				openOnHover
				delay={ 200 }
				closeDelay={ 200 }
				aria-label={ label }
				className={ clsx( 'dashboard-infotip', className ) }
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
