import { Button, Dropdown } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chevronUpDown } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { canManageSite } from '../../../../utils/site-permissions';
import useStagingSite from '../../hooks/use-staging-site';
import Environment from '../environment';
import EnvironmentSwitcherDropdown from './environment-switcher-dropdown';
import type { Site } from '@automattic/api-core';

import './style.scss';

const SidebarEnvironmentSwitcher = ( { site }: { site: Site } ) => {
	const {
		productionSite,
		stagingSiteId,
		stagingSite,
		isStagingSiteCreating,
		isStagingSiteDeleting,
		handleAddStagingSite,
		environmentType,
	} = useStagingSite( site );

	// TODO: Let's make sure to revise these conditions and simplify them once we have the design and the full understanding of how the
	// deletion in progress should look like and if it should have a loading state during deletion.
	const canToggle =
		( productionSite && canManageSite( productionSite ) ) ||
		( stagingSite && canManageSite( stagingSite ) );

	return (
		<Stack
			gap="sm"
			align="center"
			justify="space-between"
			style={ { flexShrink: 0 } }
			className="sidebar-environment-switcher"
		>
			<Environment environmentType={ environmentType } />
			{ canToggle && (
				<Dropdown
					renderToggle={ ( { isOpen, onToggle } ) => (
						<Button
							className="sidebar-environment-switcher__toggle"
							variant="tertiary"
							onClick={ onToggle }
							onKeyDown={ ( event: React.KeyboardEvent ) => {
								if ( ! isOpen && event.code === 'ArrowDown' ) {
									event.preventDefault();
									onToggle();
								}
							} }
							aria-haspopup="true"
							aria-expanded={ isOpen }
							label={ __( 'Switch environment' ) }
							icon={ chevronUpDown }
							size="small"
						/>
					) }
					renderContent={ ( { onClose } ) => (
						<EnvironmentSwitcherDropdown
							currentSite={ site }
							productionSite={ productionSite }
							stagingSiteId={ stagingSiteId }
							stagingSite={ stagingSite }
							onClose={ onClose }
							onAddStagingSite={ handleAddStagingSite }
							isStagingSiteDeleting={ isStagingSiteDeleting }
							isStagingSiteCreating={ isStagingSiteCreating }
						/>
					) }
				/>
			) }
		</Stack>
	);
};

export default SidebarEnvironmentSwitcher;
