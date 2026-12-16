import { Dropdown, MenuGroup, MenuItem, NavigableMenu } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chevronDown } from '@wordpress/icons';
import { Button } from '@wordpress/ui';
import { getEditCommentLink } from '../../panel/helpers/notes';
import { emit } from '../events';
import HotkeyContainer from './container-hotkey';
import { useApproveNote, useRemoveNote } from './use-note-mutations';
import type { Note } from '../types';

type MenuAction = {
	hotkey: string;
	label: string;
	isDestructive?: boolean;
	action: () => void;
};

export default function ActionsMenu( {
	hasAction,
	isApproved,
	note,
	goBack,
}: {
	hasAction: ( ...types: string[] ) => boolean;
	isApproved: boolean;
	note: Note;
	goBack: () => void;
} ) {
	const approve = useApproveNote( note );
	const { isBusy, remove } = useRemoveNote( note, goBack );

	const { site: siteId, post: postId, comment: commentId } = note.meta?.ids ?? {};

	const canUnapprove = isApproved && hasAction( 'approve-comment' );
	const safeActions: ( MenuAction | false )[] = [
		hasAction( 'edit-comment' ) && {
			hotkey: 'e',
			label: __( 'Edit' ),
			action: () =>
				emit( {
					type: 'EDIT_COMMENT',
					siteId,
					postId,
					commentId,
					href: getEditCommentLink( note ),
				} ),
		},
		canUnapprove && {
			hotkey: 'a',
			label: __( 'Unapprove' ),
			action: () => approve( ! isApproved ),
		},
	];
	const removeActions: ( MenuAction | false )[] = [
		hasAction( 'spam-comment' ) && {
			hotkey: 's',
			label: __( 'Mark as spam' ),
			action: () => remove( 'spam' ),
		},
		hasAction( 'trash-comment' ) && {
			hotkey: 't',
			label: __( 'Move to trash' ),
			isDestructive: true,
			action: () => remove( 'trash' ),
		},
	];
	const groups = [ safeActions, removeActions ]
		.map( ( group ) => group.filter( ( item ): item is MenuAction => !! item ) )
		.filter( ( group ) => group.length > 0 );

	// The items only mount while the menu is open, so the shortcuts live out here.
	const shortcuts = groups.flat().map( ( { hotkey, action } ) => ( { hotkey, action } ) );

	return (
		<HotkeyContainer shortcuts={ shortcuts }>
			<Dropdown
				className="wpnc__actions-menu-dropdown"
				popoverProps={ { placement: 'bottom-end', className: 'wpnc__actions-menu' } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button
						className="wpnc__actions-menu-toggle"
						variant="outline"
						tone="neutral"
						size="compact"
						aria-expanded={ isOpen }
						aria-haspopup="menu"
						onClick={ onToggle }
						loading={ isBusy }
						disabled={ isBusy }
						focusableWhenDisabled
					>
						{ __( 'Actions' ) }
						<Button.Icon icon={ chevronDown } />
					</Button>
				) }
				renderContent={ ( { onClose } ) => (
					<NavigableMenu role="menu" aria-label={ __( 'Actions' ) }>
						{ groups.map( ( group ) => (
							<MenuGroup key={ group[ 0 ].hotkey }>
								{ group.map( ( { hotkey, label, isDestructive, action } ) => (
									<MenuItem
										key={ hotkey }
										isDestructive={ isDestructive }
										onClick={ ( event ) => {
											// Prevent the notification panel from being closed.
											event.stopPropagation();
											onClose();
											action();
										} }
									>
										{ label }
									</MenuItem>
								) ) }
							</MenuGroup>
						) ) }
					</NavigableMenu>
				) }
			/>
		</HotkeyContainer>
	);
}
