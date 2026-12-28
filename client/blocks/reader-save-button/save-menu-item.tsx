import { useTranslate } from 'i18n-calypso';
import PopoverMenuItem from 'calypso/components/popover-menu/item';
import { SaveIcon } from './save-icon';
import type { ComponentProps } from 'react';

interface SaveMenuItemProps extends ComponentProps< typeof PopoverMenuItem > {
	saved: boolean;
}

/**
 * Passes on its props, since the menu adds its own to each item.
 */
export function SaveMenuItem( { saved, ...props }: SaveMenuItemProps ) {
	const translate = useTranslate();
	return (
		<PopoverMenuItem { ...props } icon={ <SaveIcon iconSize={ 24 } saved={ saved } /> }>
			{ saved
				? translate( 'Unsave', {
						comment: 'Verb. Removes a post from the reader’s saved posts.',
					} )
				: translate( 'Save', { comment: 'Verb. Saves a post to read later.' } ) }
		</PopoverMenuItem>
	);
}
