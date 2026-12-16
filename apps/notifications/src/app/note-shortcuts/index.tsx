import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { keyboard } from '@wordpress/icons';
import { Popover } from '@wordpress/ui';
import { useRef } from 'react';
import { emit } from '../events';
import { useShortcutsPopoverOpen } from '../use-shortcuts';

import './style.scss';

const getShortcuts = () => [
	{ key: 'n', label: __( 'Toggle panel' ) },
	{ key: '↓', label: __( 'Next' ) },
	{ key: '↑', label: __( 'Previous' ) },
	{ key: '←', label: __( 'Left' ) },
	{ key: '→', label: __( 'Right' ) },
	{ key: 'a', label: __( 'View all' ) },
	{ key: 'u', label: __( 'View unread' ) },
	{ key: 'c', label: __( 'View comments' ) },
	{ key: 'f', label: __( 'View subscribers' ) },
	{ key: 'l', label: __( 'View likes' ) },
	{ key: 'i', label: __( 'Toggle shortcuts menu' ) },
];

/**
 * Renders the keyboard shortcuts button and the popover listing the panel's shortcuts.
 */
export default function NoteShortcuts() {
	const isOpen = useShortcutsPopoverOpen();
	const containerRef = useRef< HTMLDivElement >( null );

	return (
		<div
			ref={ containerRef }
			className="wpnc__keyboard-shortcuts"
			onBlur={ ( event ) => {
				if (
					isOpen &&
					event.relatedTarget &&
					! event.currentTarget.contains( event.relatedTarget )
				) {
					emit( { type: 'CLOSE_SHORTCUTS_POPOVER' } );
				}
			} }
		>
			<Popover.Root
				open={ isOpen }
				onOpenChange={ ( willOpen: boolean ) => {
					if ( willOpen !== isOpen ) {
						emit( { type: 'TOGGLE_SHORTCUTS_POPOVER' } );
					}
				} }
			>
				<Popover.Trigger
					render={ <Button size="small" icon={ keyboard } label={ __( 'Keyboard shortcuts' ) } /> }
				/>
				<Popover.Popup
					className="wpnc__keyboard-shortcuts-popover"
					portal={ <Popover.Portal container={ containerRef } /> }
					positioner={ <Popover.Positioner align="end" /> }
				>
					<Popover.Title className="wpnc__keyboard-shortcuts-title">
						{ __( 'Keyboard shortcuts' ) }
					</Popover.Title>
					<ul className="wpnc__keyboard-shortcuts-list">
						{ getShortcuts().map( ( { key, label } ) => (
							<li key={ key }>
								<kbd>{ key }</kbd>
								{ label }
							</li>
						) ) }
					</ul>
				</Popover.Popup>
			</Popover.Root>
		</div>
	);
}
