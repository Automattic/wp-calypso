import { activeAgencyQuery } from '@automattic/api-queries';
import { useQuery } from '@tanstack/react-query';
import { Button, ToggleControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { Card, CardBody, CardDivider, CardHeader } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { ApprovalGate } from '../../../approval/components/approval-gate';
import { useReferralToggle } from '../../../referral-mode/hooks/use-referral-toggle';
import { HOSTING_REFERRAL_COMMISSION_PERCENTAGE } from '../../../referral-mode/utils';
import { useScheduleCall } from '../../../tiers/hooks/use-schedule-call';

interface PressablePremiumGateProps {
	/** The selected plan, e.g. "Pressable Premium 3". */
	label: string;
}

/** The purchase rail on the Premium tab with referrals off: Premium plans are only sold through referrals. */
export default function PressablePremiumGate( { label }: PressablePremiumGateProps ) {
	const { recordTracksEvent } = useAnalytics();
	const { checked, disabled, onChange, isGated, isGateOpen, closeGate } = useReferralToggle();
	const { data: agency } = useQuery( activeAgencyQuery() );
	const { scheduleCall, isLoading } = useScheduleCall( agency?.id );

	const onReferToggle = ( value: boolean ) => {
		if ( ! ( value && isGated ) ) {
			recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_premium_refer_now_click' );
		}
		onChange( value );
	};

	const onTalkToUsClick = () => {
		recordTracksEvent( 'calypso_a4a_marketplace_hosting_pressable_premium_talk_to_us_click' );
		scheduleCall();
	};

	return (
		<Card>
			{ isGateOpen && <ApprovalGate kind="referral" onClose={ closeGate } /> }
			<CardHeader>
				<SectionHeader level={ 3 } title={ __( 'Currently selected' ) } />
			</CardHeader>
			<CardBody>
				<Stack direction="column" gap="lg" align="stretch">
					<Stack direction="column" gap="sm">
						<Text>{ label }</Text>
						<Text tone="muted">
							{ sprintf(
								/* translators: %d is the commission percentage. */
								__(
									'Premium plans are sold through referrals. Turn on “Refer to clients” to refer this plan to a client and earn %d%% commission on every payment.'
								),
								HOSTING_REFERRAL_COMMISSION_PERCENTAGE
							) }
						</Text>
					</Stack>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ checked }
						disabled={ disabled }
						label={ __( 'Refer to clients' ) }
						onChange={ onReferToggle }
					/>
					<CardDivider />
					<div>
						<Button
							variant="link"
							isBusy={ isLoading }
							disabled={ isLoading }
							onClick={ onTalkToUsClick }
						>
							{ __( 'Buying for your agency? Talk to us ↗' ) }
						</Button>
					</div>
				</Stack>
			</CardBody>
		</Card>
	);
}
