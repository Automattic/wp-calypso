import {
	a4aFeedbackSurveyMutation,
	activeAgencyQuery,
	agencyDashboardOptInMutation,
} from '@automattic/api-queries';
import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { Button, Modal, TextareaControl, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import DashboardFeedbackCard from '../../../../agency/dashboard-opt-in/components/feedback-card';
import {
	canSwitchAgencyDashboard,
	isOnNewAgencyDashboard,
} from '../../../../agency/dashboard-opt-in/utils';
import { OWNER_ROLE } from '../../../../agency/team/constants';
import { useAnalytics } from '../../../../app/analytics';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { ButtonStack } from '../../../../components/button-stack';
import { Card, CardBody } from '../../../../components/card';
import { Notice, NoticeActionLinkButton } from '../../../../components/notice';
import { PageHeader } from '../../../../components/page-header';
import PageLayout from '../../../../components/page-layout';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { a4aLink } from '../../../../utils/link';

/**
 * Agency > Classic dashboard: which dashboard the whole agency uses. Only the owner can change it,
 * and switching back asks why first, since it moves everyone on the team. Agencies that support
 * placed on the new dashboard can't switch, so they only get the feedback form.
 */
export default function AgencyDashboardScreen() {
	const { recordTracksEvent } = useAnalytics();
	const { data: agency } = useSuspenseQuery( activeAgencyQuery() );
	const { mutate, isPending } = useMutation(
		withSnackbar( agencyDashboardOptInMutation( agency?.id ), {
			// Switching back leaves for the classic dashboard, so only turning it on confirms.
			success: ( _data, choice ) =>
				choice === 'opt-in' ? __( 'New dashboard turned on.' ) : undefined,
			error: ( _error, choice ) =>
				choice === 'opt-in'
					? __( 'Failed to turn on the new dashboard.' )
					: __( 'Failed to switch to the classic dashboard.' ),
		} )
	);
	const [ isConfirmOpen, setIsConfirmOpen ] = useState( false );
	const [ reason, setReason ] = useState( '' );
	const { mutate: fileSurvey, isPending: isFilingSurvey } = useMutation(
		a4aFeedbackSurveyMutation()
	);

	const isSwitchingBack = isPending || isFilingSurvey;
	const isOwner = agency?.user?.role === OWNER_ROLE;
	const isOptedIn = isOnNewAgencyDashboard( agency );
	const previousDashboardUrl = a4aLink( '/overview' );

	if ( ! canSwitchAgencyDashboard( agency ) ) {
		return (
			<PageLayout
				size="small"
				header={
					<PageHeader
						title={ __( 'Feedback' ) }
						description={ __( 'Help us make the dashboard work better for your agency.' ) }
					/>
				}
			>
				{ agency && <DashboardFeedbackCard agencyId={ agency.id } /> }
			</PageLayout>
		);
	}

	const handleToggle = ( enabled: boolean ) => {
		recordTracksEvent( 'calypso_a4a_dashboard_opt_in_toggle_click', { enabled } );

		if ( ! enabled ) {
			setIsConfirmOpen( true );
			return;
		}

		mutate( 'opt-in' );
	};

	const handleCancelSwitchBack = () => {
		recordTracksEvent( 'calypso_a4a_dashboard_opt_out_cancel' );
		setIsConfirmOpen( false );
	};

	const goToPreviousDashboard = () => {
		window.location.href = previousDashboardUrl;
	};

	const handleSwitchBack = () => {
		const comment = reason.trim();
		recordTracksEvent( 'calypso_a4a_dashboard_opt_out_confirm', { has_reason: !! comment } );

		mutate( 'opt-out', {
			onSuccess: () => {
				if ( ! agency ) {
					goToPreviousDashboard();
					return;
				}
				// Leave only once the reason is sent, or the navigation would cancel it.
				fileSurvey(
					{
						site_id: agency.id,
						survey_id: 'dashboard-switched-back',
						survey_responses: { comment: { text: comment }, suggestions: { text: '' } },
					},
					{ onSettled: goToPreviousDashboard }
				);
			},
		} );
	};

	return (
		<PageLayout
			size="small"
			header={
				<PageHeader
					title={ __( 'Classic dashboard' ) }
					description={ __( 'Choose which dashboard your agency uses.' ) }
				/>
			}
		>
			<Stack direction="column" gap="lg">
				<Card>
					<CardBody>
						<Stack direction="column" gap="lg" align="flex-start">
							<SectionHeader
								title={ __( 'New dashboard' ) }
								description={ __(
									'The new dashboard brings your sites, purchases, and earnings together. Everyone on your team uses the dashboard you choose.'
								) }
								level={ 3 }
							/>
							<ToggleControl
								__nextHasNoMarginBottom
								checked={ isOptedIn }
								label={ __( 'Use the new dashboard' ) }
								help={ isOwner ? undefined : __( 'Only the agency owner can change this.' ) }
								disabled={ ! isOwner || isPending }
								onChange={ handleToggle }
							/>
						</Stack>
					</CardBody>
				</Card>
				{ isOptedIn && agency && <DashboardFeedbackCard agencyId={ agency.id } /> }
				{ ! isOptedIn && (
					<Notice
						title={ __( 'Prefer the classic dashboard?' ) }
						variant="info"
						actions={
							<NoticeActionLinkButton
								variant="solid"
								href={ previousDashboardUrl }
								onClick={ () => recordTracksEvent( 'calypso_a4a_dashboard_opt_in_return_click' ) }
							>
								{ __( 'Go to the classic dashboard' ) }
							</NoticeActionLinkButton>
						}
					>
						{ __( 'Your team will use the classic dashboard until you turn the new one back on.' ) }
					</Notice>
				) }
			</Stack>
			{ isConfirmOpen && (
				<Modal
					title={ __( 'Switch to the classic dashboard?' ) }
					size="medium"
					onRequestClose={ isSwitchingBack ? () => {} : handleCancelSwitchBack }
				>
					<Stack direction="column" gap="xl">
						<Text>
							{ __(
								'Your whole team will use the classic dashboard. You can turn the new one back on here at any time.'
							) }
						</Text>
						<TextareaControl
							__nextHasNoMarginBottom
							label={ __( 'What made you switch back?' ) }
							help={ __( 'Your answer helps us fix what’s missing.' ) }
							value={ reason }
							onChange={ setReason }
							rows={ 3 }
							disabled={ isSwitchingBack }
						/>
						<ButtonStack justify="flex-end">
							<Button
								__next40pxDefaultSize
								variant="tertiary"
								onClick={ handleCancelSwitchBack }
								disabled={ isSwitchingBack }
							>
								{ __( 'Cancel' ) }
							</Button>
							<Button
								__next40pxDefaultSize
								variant="primary"
								onClick={ handleSwitchBack }
								isBusy={ isSwitchingBack }
								disabled={ isSwitchingBack || ! reason.trim() }
							>
								{ __( 'Switch to the classic dashboard' ) }
							</Button>
						</ButtonStack>
					</Stack>
				</Modal>
			) }
		</PageLayout>
	);
}
