import { Button } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useAnalytics } from '../../../../app/analytics';
import { ActionList } from '../../../../components/action-list';
import InlineSupportLink from '../../../../components/inline-support-link';
import Notice from '../../../../components/notice';
import RouterLinkButton from '../../../../components/router-link-button';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { useContactSupport } from '../../../hooks/use-contact-support';
import { TEAM_ROUTE } from '../../paths';
import type { AgencyTeamInviteAgency } from '@automattic/api-core';

const TEAM_MEMBERS_SUPPORT_URL =
	'https://agencieshelp.automattic.com/knowledge-base/invite-and-manage-team-members/#accepting-an-invitation-a-team-member-s-guide';

export default function NoMultiAgencyMessage( {
	currentAgency,
	targetAgency,
	isOwner,
}: {
	currentAgency: AgencyTeamInviteAgency;
	targetAgency: AgencyTeamInviteAgency;
	isOwner: boolean;
} ) {
	const { recordTracksEvent } = useAnalytics();
	const { openContactForm } = useContactSupport();

	const goToTeamButton = (
		<RouterLinkButton
			variant="secondary"
			size="compact"
			to={ TEAM_ROUTE }
			target="_blank"
			rel="noreferrer"
			onClick={ () => recordTracksEvent( 'calypso_a4a_team_current_agency_link_click' ) }
		>
			{ __( 'Go to Team' ) }
		</RouterLinkButton>
	);

	return (
		<>
			<Notice variant="warning" title={ __( 'You can only join one agency dashboard at a time.' ) }>
				<Text>
					{ isOwner
						? sprintf(
								/* translators: %1$s and %2$s are agency names */
								__(
									'To join %1$s, first transfer ownership of %2$s to another team member, then leave its dashboard.'
								),
								targetAgency.name,
								currentAgency.name
							)
						: sprintf(
								/* translators: %1$s and %2$s are agency names */
								__( 'To join %1$s, first leave the %2$s dashboard.' ),
								targetAgency.name,
								currentAgency.name
							) }
				</Text>
			</Notice>
			<ActionList title={ __( 'How to fix this:' ) }>
				{ isOwner && (
					<ActionList.ActionItem
						title={ sprintf(
							/* translators: %s is an agency name */
							__( 'Transfer ownership of %s' ),
							currentAgency.name
						) }
						description={ __(
							'In the Team section, make another active team member the owner. You’ll become a regular team member.'
						) }
						actions={ goToTeamButton }
					/>
				) }
				<ActionList.ActionItem
					title={ sprintf(
						/* translators: %s is an agency name */
						__( 'Leave the %s dashboard' ),
						currentAgency.name
					) }
					description={
						isOwner
							? __( 'Then remove yourself in the Team section.' )
							: sprintf(
									/* translators: %s is an agency name */
									__( 'Visit the %s dashboard and remove yourself in the Team section.' ),
									currentAgency.name
								)
					}
					actions={ isOwner ? null : goToTeamButton }
				/>
				<ActionList.ActionItem
					title={ sprintf(
						/* translators: %s is an agency name */
						__( 'Join the %s dashboard' ),
						targetAgency.name
					) }
					description={ sprintf(
						/* translators: %s is an agency name */
						__( 'Click the invite link in your email again to join %s.' ),
						targetAgency.name
					) }
					actions={ null }
				/>
			</ActionList>
			{ isOwner && <Text>{ __( 'No other team members? Contact support for help.' ) }</Text> }
			<Stack direction="column" gap="md" align="flex-start">
				<SectionHeader level={ 3 } title={ __( 'Learn more about Agency membership' ) } />
				<InlineSupportLink
					supportLink={ TEAM_MEMBERS_SUPPORT_URL }
					forceOpenInHelpCenter
					onClick={ () => recordTracksEvent( 'calypso_a4a_team_learn_more_joining_agency_click' ) }
				>
					{ __( 'Team members Knowledge Base article' ) }
				</InlineSupportLink>
				<Button
					variant="link"
					onClick={ () => {
						recordTracksEvent( 'calypso_a4a_team_contact_support_click' );
						openContactForm();
					} }
				>
					{ __( 'Contact support' ) }
				</Button>
			</Stack>
		</>
	);
}
