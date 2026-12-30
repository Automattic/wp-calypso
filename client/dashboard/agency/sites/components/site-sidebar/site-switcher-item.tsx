import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chevronUpDown } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { SidebarMenuSwitcherItem } from '../../../../components/sidebar-menu';
import { Text } from '../../../../components/text';
import { getDisplayUrl, getSiteName, getSiteUrl } from '../../dataviews/site-data';
import AgencySiteIcon from '../site-icon';
import AgencySiteSwitcher from '../site-switcher';
import type { AgencySite } from '@automattic/api-core';

export default function AgencySiteSwitcherItem( { site }: { site: AgencySite } ) {
	return (
		<SidebarMenuSwitcherItem
			switcher={
				<AgencySiteSwitcher
					site={ site }
					renderToggle={ ( { isOpen, onToggle } ) => (
						<Button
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
							label={ __( 'Switch site' ) }
							icon={ chevronUpDown }
							size="small"
						/>
					) }
				/>
			}
		>
			<Stack gap="sm" align="center" justify="flex-start">
				<AgencySiteIcon site={ site } size={ 36 } />
				<Stack direction="column" style={ { flex: 1, minWidth: 0 } }>
					<Text variant="heading-md" truncate>
						{ getSiteName( site ) }
					</Text>
					<Link
						openInNewTab
						href={ getSiteUrl( site ) }
						style={ { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }
					>
						{ getDisplayUrl( site ) }
					</Link>
				</Stack>
			</Stack>
		</SidebarMenuSwitcherItem>
	);
}
