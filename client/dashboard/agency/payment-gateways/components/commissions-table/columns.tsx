import { localizeUrl } from '@automattic/i18n-utils';
import {
	__experimentalDropdownContentWrapper as DropdownContentWrapper,
	Button,
	Dropdown,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { Text } from '../../../../components/text';
import { getIneligibleReasonInfo } from '../../../woopayments/components/site-columns';
import type { GatewayEarnings, GatewaySite } from '../../types';

const PROGRAM_INCENTIVES_URL = 'https://automattic.com/for-agencies/program-incentives/';

export const EmptyValue = () => <Text tone="muted">&mdash;</Text>;

export function StatusColumn( {
	site,
	onContinueSetup,
}: {
	site: GatewaySite;
	onContinueSetup: ( site: GatewaySite ) => void;
} ) {
	switch ( site.state ) {
		case '':
			return (
				<Button variant="link" onClick={ () => onContinueSetup( site ) }>
					{ __( 'Continue setup' ) }
				</Button>
			);
		case 'active':
			return <Badge intent="stable">{ __( 'Active' ) }</Badge>;
		case 'disconnected':
			return <Badge intent="high">{ __( 'Disconnected' ) }</Badge>;
		default:
			return <EmptyValue />;
	}
}

function getReasonInfo( { gateway }: GatewaySite, reason: string ) {
	if ( gateway === 'woopayments' ) {
		return getIneligibleReasonInfo( reason );
	}
	return {
		message:
			reason === 'moved_from_woopayments'
				? __(
						'This store used WooPayments before Stripe. Moving a store from WooPayments to Stripe doesn’t qualify for revenue share.'
					)
				: __( 'This store isn’t eligible for Stripe revenue share under the program criteria.' ),
		link: PROGRAM_INCENTIVES_URL,
		linkText: __( 'Learn more about the incentive ↗' ),
	};
}

export function EligibilityColumn( {
	site,
	earnings,
}: {
	site: GatewaySite;
	earnings?: GatewayEarnings;
} ) {
	// Without the gateway's earnings there is nothing to say about the store yet.
	if ( site.state !== 'active' || ! earnings ) {
		return <EmptyValue />;
	}

	if ( earnings.data?.commission_eligible_sites?.includes( site.blogId ) ) {
		return <Badge intent="stable">{ __( 'Eligible' ) }</Badge>;
	}

	const reason = earnings.data?.commission_ineligible_sites?.find(
		( { blog_id } ) => blog_id === site.blogId
	)?.ineligible_reason;
	const { message, link, linkText } = getReasonInfo( site, reason ?? '' );

	return (
		<Stack gap="xs" align="center" justify="flex-start">
			<Badge intent="high" style={ { whiteSpace: 'nowrap', flexShrink: 0 } }>
				{ __( 'Not eligible' ) }
			</Badge>
			<Dropdown
				className="payment-gateways-commissions-table__info"
				focusOnMount
				popoverProps={ { placement: 'bottom', offset: 12 } }
				renderToggle={ ( { isOpen, onToggle } ) => (
					<Button
						size="small"
						icon={ info }
						iconSize={ 16 }
						aria-label={ __( 'More information about commission eligibility' ) }
						aria-expanded={ isOpen }
						onClick={ onToggle }
					/>
				) }
				renderContent={ () => (
					<DropdownContentWrapper paddingSize="none">
						<Stack direction="column" gap="md" className="woopayments-status-popover">
							<Text>{ message }</Text>
							<Button
								variant="link"
								className="woopayments-status-popover__link"
								href={ localizeUrl( link ) }
								target="_blank"
								rel="noopener noreferrer"
							>
								{ linkText }
							</Button>
						</Stack>
					</DropdownContentWrapper>
				) }
			/>
		</Stack>
	);
}
