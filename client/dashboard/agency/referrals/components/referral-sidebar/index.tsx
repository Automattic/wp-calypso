import { __ } from '@wordpress/i18n';
import { category, people, receipt } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import {
	SidebarBackButton,
	SidebarMenu,
	SidebarMenuItem,
} from '../../../../components/sidebar-menu';
import { useReferral } from '../../hooks/use-referral';
import ReferralSwitcherItem from './referral-switcher-item';

export default function ReferralSidebar() {
	const { referral, agencyId } = useReferral();
	const referralId = referral ? String( referral.id ) : '';

	return (
		<Stack direction="column" gap="sm">
			<SidebarBackButton to="/referrals">{ __( 'Back to Referrals' ) }</SidebarBackButton>
			{ referral && (
				<Stack direction="column" gap="lg">
					<SidebarMenu>
						<ReferralSwitcherItem referral={ referral } agencyId={ agencyId } />
					</SidebarMenu>
					<SidebarMenu>
						<SidebarMenuItem
							icon={ category }
							to={ `/referrals/${ referralId }` }
							activeOptions={ { exact: true } }
						>
							{ __( 'Overview' ) }
						</SidebarMenuItem>
						<SidebarMenuItem icon={ people } to={ `/referrals/${ referralId }/orders` }>
							{ __( 'Referrals' ) }
						</SidebarMenuItem>
						<SidebarMenuItem icon={ receipt } to={ `/referrals/${ referralId }/purchases` }>
							{ __( 'Purchases' ) }
						</SidebarMenuItem>
					</SidebarMenu>
				</Stack>
			) }
		</Stack>
	);
}
