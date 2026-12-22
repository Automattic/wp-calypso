import { activeAgencyQuery, tipaltiPayeeQuery } from '@automattic/api-queries';
import { formatNumber } from '@automattic/number-formatters';
import { useQuery } from '@tanstack/react-query';
import { Button, Icon } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { reusableBlock } from '@wordpress/icons';
import { Badge, Link, Stack } from '@wordpress/ui';
import { useMemo, useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import EmptyState from '../../../../components/empty-state';
import InlineSupportLink from '../../../../components/inline-support-link';
import RouterLinkButton from '../../../../components/router-link-button';
import { Text } from '../../../../components/text';
import { ApprovalGate, useIsApprovalGated } from '../../../approval/components/approval-gate';
import { isAgencyApproved } from '../../../approval/utils';
import { useBackHereSearch } from '../../../components/fullscreen-page';
import tipaltiLogo from '../../../payouts/components/tipalti-logo';
import { getAccountStatus } from '../../../payouts/utils/account-status';
import { useMarketplaceType } from '../../../referral-mode/hooks/use-marketplace-type';
import { MARKETPLACE_HOSTING_ROUTE } from '../../../utils/marketplace-paths';

const AGENCY_EARNINGS_LEARN_MORE_LINK =
	'https://agencieshelp.automattic.com/knowledge-base/automattic-for-agencies-earnings/';

export default function ReferralsEmptyState( { agencyId }: { agencyId: number } ) {
	const { recordTracksEvent } = useAnalytics();
	const { updateMarketplaceType } = useMarketplaceType();
	const { data: payee } = useQuery( tipaltiPayeeQuery( agencyId ) );
	const accountStatus = useMemo( () => getAccountStatus( payee ), [ payee ] );
	const hasPayeeAccount = !! accountStatus?.status;
	const { data: agency } = useQuery( activeAgencyQuery() );
	const isGated = useIsApprovalGated();
	const [ isGateOpen, setIsGateOpen ] = useState( false );
	const backHereSearch = useBackHereSearch();

	return (
		<EmptyState.Wrapper>
			{ isGateOpen && <ApprovalGate kind="referral" onClose={ () => setIsGateOpen( false ) } /> }
			<EmptyState>
				<EmptyState.Header>
					<EmptyState.Title>
						{ sprintf(
							/* translators: %s is a commission percentage, e.g. 50% */
							__( 'Recommend our products. Earn up to a %s commission.' ),
							formatNumber( 0.5, { numberFormatOptions: { style: 'percent' } } )
						) }
					</EmptyState.Title>
					<EmptyState.Description>
						{ createInterpolateElement(
							__(
								'Make money when your clients buy Automattic products, hosting, or use WooPayments. No promo codes needed. <a>How much money will I make?</a>'
							),
							{
								a: (
									<InlineSupportLink
										supportLink={ AGENCY_EARNINGS_LEARN_MORE_LINK }
										forceOpenInHelpCenter
									/>
								),
							}
						) }
					</EmptyState.Description>
				</EmptyState.Header>
				<EmptyState.Content>
					<EmptyState.ActionList>
						<EmptyState.ActionItem
							title={ __( 'Refer products and hosting' ) }
							description={ sprintf(
								/* translators: %s is a commission percentage, e.g. 50% */
								__( 'Receive up to a %s commission.' ),
								formatNumber( 0.5, { numberFormatOptions: { style: 'percent' } } )
							) }
							decoration={ <Icon icon={ reusableBlock } size={ 24 } /> }
							actions={
								isGated ? (
									<Button
										variant="primary"
										size="compact"
										__next40pxDefaultSize
										onClick={ () => setIsGateOpen( true ) }
									>
										{ __( 'Get started' ) }
									</Button>
								) : (
									<RouterLinkButton
										variant={ hasPayeeAccount ? 'primary' : 'secondary' }
										size="compact"
										__next40pxDefaultSize
										to={ MARKETPLACE_HOSTING_ROUTE }
										onClick={ () => {
											updateMarketplaceType( 'referral' );
											recordTracksEvent( 'calypso_a4a_referrals_get_started_button_click' );
										} }
									>
										{ __( 'Get started' ) }
									</RouterLinkButton>
								)
							}
						/>
						{ isAgencyApproved( agency ) && (
							<EmptyState.ActionItem
								title={
									<Stack gap="sm" align="center" justify="flex-start" render={ <span /> }>
										<span>{ __( 'Prepare to get paid' ) }</span>
										{ accountStatus && (
											<Badge intent={ accountStatus.badgeIntent }>{ accountStatus.status }</Badge>
										) }
									</Stack>
								}
								description={
									// Keyed so React swaps the whole node, which avoids a Google Translate DOM crash (react/react#11538).
									<Text key={ accountStatus?.statusReason ? 'reason' : 'tipalti' } variant="muted">
										{ accountStatus?.statusReason ??
											createInterpolateElement( __( 'With <a>Tipalti</a>, our secure platform.' ), {
												a: <Link openInNewTab href="https://tipalti.com/" children={ null } />,
											} ) }
									</Text>
								}
								decoration={
									<span style={ { display: 'flex', alignItems: 'center', height: 24 } }>
										{ tipaltiLogo }
									</span>
								}
								actions={
									<RouterLinkButton
										variant={ hasPayeeAccount ? 'secondary' : 'primary' }
										size="compact"
										__next40pxDefaultSize
										to="/payout-settings"
										search={ backHereSearch }
										onClick={ () =>
											recordTracksEvent( 'calypso_a4a_referrals_add_bank_details_button_click' )
										}
									>
										{ hasPayeeAccount ? __( 'Edit my details' ) : __( 'Add my details' ) }
									</RouterLinkButton>
								}
							/>
						) }
					</EmptyState.ActionList>
				</EmptyState.Content>
			</EmptyState>
		</EmptyState.Wrapper>
	);
}
