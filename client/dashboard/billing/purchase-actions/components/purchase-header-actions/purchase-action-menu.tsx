import { DropdownMenu, MenuGroup, MenuItem } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { moreVertical } from '@wordpress/icons';
import type { PurchaseHeaderAction } from '../../hooks/use-purchase-header-actions';

export default function PurchaseActionMenu( { actions }: { actions: PurchaseHeaderAction[] } ) {
	if ( actions.length === 0 ) {
		return null;
	}

	return (
		<DropdownMenu
			toggleProps={ { __next40pxDefaultSize: true } }
			icon={ moreVertical }
			label={ __( 'Quick actions' ) }
		>
			{ () => (
				<MenuGroup>
					{ actions.map( ( action ) => (
						<MenuItem
							key={ action.label }
							onClick={ () => {
								action.recordClick();
								window.location.href = action.href;
							} }
						>
							{ action.label }
						</MenuItem>
					) ) }
				</MenuGroup>
			) }
		</DropdownMenu>
	);
}
