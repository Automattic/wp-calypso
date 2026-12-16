import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { chevronUpDown } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { Suspense, lazy } from 'react';
import { useAnalytics } from '../../../app/analytics';
import { SidebarMenuSwitcherItem } from '../../../components/sidebar-menu';
import SiteIcon from '../../../components/site-icon';
import { Text } from '../../../components/text';
import { getSiteDisplayName } from '../../../utils/site-name';
import { getSiteDisplayUrl } from '../../../utils/site-url';
import type { Site } from '@automattic/api-core';

const SiteSwitcher = lazy( () => import( '../site-switcher' ) );

export default function SiteSwitcherItem( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();

	return (
		<SidebarMenuSwitcherItem
			switcher={
				<Suspense fallback={ null }>
					<SiteSwitcher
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
				</Suspense>
			}
		>
			<Stack gap="sm" align="center" justify="flex-start">
				<SiteIcon site={ site } size={ 36 } />
				<Stack direction="column" style={ { minWidth: 0 } }>
					<Text weight={ 500 } truncate numberOfLines={ 1 }>
						{ getSiteDisplayName( site ) }
					</Text>
					<Link
						openInNewTab
						href={ site.URL }
						style={ { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }
						onClick={ () => {
							recordTracksEvent( 'calypso_dashboard_site_switcher_site_url_click' );
						} }
					>
						{ getSiteDisplayUrl( site ) }
					</Link>
				</Stack>
			</Stack>
		</SidebarMenuSwitcherItem>
	);
}
