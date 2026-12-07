import { Popover, VisuallyHidden } from '@wordpress/ui';
import { clsx } from 'clsx';
import { useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import './style.scss';

interface InfotipPopupProps {
	/**
	 * Names the popover for screen readers. Use the trigger's text, or what it's about.
	 */
	title: string;
	/**
	 * The explanation. Line breaks in a string are kept.
	 */
	description?: ReactNode;
}

/**
 * The popover on its own, for components that bring their own trigger, like `Badge` with its
 * `infotip` prop.
 */
export function InfotipPopup( { title, description }: InfotipPopupProps ) {
	return (
		<Popover.Popup className="dashboard-infotip__popup">
			<VisuallyHidden render={ <Popover.Title /> }>{ title }</VisuallyHidden>
			<Popover.Description>{ description }</Popover.Description>
		</Popover.Popup>
	);
}

type InfotipProps = InfotipPopupProps &
	Omit<
		ComponentProps< typeof Popover.Trigger >,
		'title' | 'openOnHover' | 'delay' | 'closeDelay' | 'nativeButton'
	>;

/**
 * Text, an icon or a button that explains itself in a popover on hover, tap, click or Enter. Use it
 * for explanations, and `Tooltip` from `@wordpress/ui` only to show the name of a control.
 *
 * Without a `description` nothing opens, so the trigger can stay mounted while it has none.
 *
 * To explain why a button is disabled, pass the button as `render` with `aria-disabled` and without
 * its `onClick`: a button with `disabled` can't open the popover.
 */
export function Infotip( {
	title,
	description,
	render,
	className,
	children,
	...triggerProps
}: InfotipProps ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const hasDescription = !! description;

	return (
		<Popover.Root
			open={ isOpen && hasDescription }
			onOpenChange={ ( open, eventDetails ) => {
				// Ignoring the press isn't enough: the popover would remember it and no longer open on hover.
				if ( open && ! hasDescription ) {
					eventDetails.cancel();
					return;
				}
				setIsOpen( open );
			} }
		>
			<Popover.Trigger
				openOnHover={ hasDescription }
				delay={ 200 }
				closeDelay={ 200 }
				render={ render }
				className={ clsx( ! render && 'dashboard-infotip__trigger', className ) }
				{ ...( ! hasDescription && { 'aria-haspopup': undefined, 'aria-expanded': undefined } ) }
				{ ...triggerProps }
			>
				{ typeof children === 'string' && ! render ? <span>{ children }</span> : children }
			</Popover.Trigger>
			<InfotipPopup title={ title } description={ description } />
		</Popover.Root>
	);
}
