import { agencyPartnerDirectoryApplicationMutation } from '@automattic/api-queries';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { sprintf, __ } from '@wordpress/i18n';
import { Link, Stack } from '@wordpress/ui';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import ActionList from '../../../../components/action-list';
import { Card, CardBody } from '../../../../components/card';
import IconList from '../../../../components/icon-list';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { getBrandMeta } from '../../utils/brand-meta';
import {
	DIRECTORY_NAMES,
	getDirectoryStatusBadge,
	hasApprovedDirectory,
	isAgencyProfileComplete,
	isApplicationCompleted,
} from '../../utils/partner-directory';
import LinkButton from '../link-button';
import NotApprovedNotice from '../not-approved-notice';
import StatusBadge from '../status-badge';
import type { DirectoryStatusBadge } from '../../utils/partner-directory';
import type { Agency, AgencyPartnerDirectorySlug, AgencyProfile } from '@automattic/api-core';

const KB_APPROVAL_PROCESS_URL =
	'https://agencieshelp.automattic.com/knowledge-base/agency-directory-listings';
const KB_PROFILE_CONTENT_URL =
	'https://agencieshelp.automattic.com/knowledge-base/agency-directory-listings/#profile-content';

/**
 * The minimal agency shape the dashboard needs. Kept structural so both the
 * dashboard (`@automattic/api-core` agency) and the A4A client (Redux agency)
 * can provide it.
 */
interface PartnerDirectoryDashboardAgency {
	id: number;
	name: string;
	profile?: AgencyProfile | null;
}

interface DirectoryStatus {
	directory: AgencyPartnerDirectorySlug;
	badge: DirectoryStatusBadge;
}

interface PartnerDirectoryDashboardContentProps {
	agency: PartnerDirectoryDashboardAgency;
	recordTracksEvent: ( eventName: string, properties?: Record< string, unknown > ) => void;
	expertiseUrl: string;
	profileUrl: string;
	onPublishSuccess?: ( agency: Agency ) => void;
	onPublishError?: () => void;
	openSupportGuide?: ( url: string ) => void;
	/**
	 * Set to false in apps without the dashboard's TanStack Router, so link
	 * buttons render plain anchors for the host app's own router to pick up.
	 */
	shouldUseRouterLink?: boolean;
	/**
	 * Set to false where the page header already introduces the program.
	 */
	showIntro?: boolean;
}

/*
 * Shared by the dashboard snackbar and the classic app's notices so the two
 * hosts can't drift apart.
 */
export const getProfilePublishedMessage = () => __( 'Profile published.' );
export const getProfilePublishFailedMessage = () => __( 'Failed to publish profile.' );

export default function PartnerDirectoryDashboardContent( {
	agency,
	recordTracksEvent,
	expertiseUrl,
	profileUrl,
	onPublishSuccess,
	onPublishError,
	openSupportGuide,
	shouldUseRouterLink,
	showIntro = true,
}: PartnerDirectoryDashboardContentProps ) {
	const profile = agency.profile;
	const application = profile?.partner_directory_application;
	const isMobile = useViewportMatch( 'mobile', '<' );
	const itemLayout = isMobile ? 'stacked' : 'inline';

	const { mutate: publishProfile, isPending: isPublishingProfile } = useMutation(
		withSnackbar( agencyPartnerDirectoryApplicationMutation( agency.id ), {
			success: getProfilePublishedMessage(),
			error: getProfilePublishFailedMessage(),
		} )
	);

	const applicationWasSubmitted = application ? application.status !== 'completed' : false;
	const isProfileComplete = isAgencyProfileComplete( profile );
	const isCompleted = isApplicationCompleted( application );

	const directories = application?.directories ?? [];

	const directoryStatuses: DirectoryStatus[] = directories.map( ( { directory, status } ) => ( {
		directory,
		badge: getDirectoryStatusBadge( status ),
	} ) );

	const hasDirectoryApproval = hasApprovedDirectory( application );
	const rejectedDirectories = directories
		.filter( ( { status } ) => status === 'rejected' )
		.map( ( { directory } ) => directory );

	const onApplyNowClick = () => {
		recordTracksEvent( 'calypso_a4a_partner_directory_dashboard_apply_now_click' );
	};

	const onFinishProfileClick = () => {
		recordTracksEvent( 'calypso_a4a_partner_directory_dashboard_finish_profile_click' );
	};

	const onEditExpertiseClick = () => {
		recordTracksEvent( 'calypso_a4a_partner_directory_dashboard_edit_expertise_click' );
	};

	const onEditProfileClick = () => {
		recordTracksEvent( 'calypso_a4a_partner_directory_dashboard_edit_profile_click' );
	};

	const onPublishProfileClick = () => {
		if ( ! profile || ! application ) {
			return;
		}

		recordTracksEvent( 'calypso_a4a_partner_directory_dashboard_publish_profile_click' );

		publishProfile(
			{
				services: profile.listing_details.services ?? [],
				products: profile.listing_details.products ?? [],
				directories: directories.map( ( { directory, urls, note } ) => ( {
					directory,
					urls,
					note,
				} ) ),
				feedback_url: application.feedback_url,
				is_published: true,
			},
			{
				onSuccess: ( updatedAgency ) => onPublishSuccess?.( updatedAgency ),
				onError: () => onPublishError?.(),
			}
		);
	};

	const supportGuideLink = ( url: string, label: string ) =>
		openSupportGuide ? (
			<Button variant="link" onClick={ () => openSupportGuide( url ) }>
				{ label }
			</Button>
		) : (
			<Link openInNewTab href={ url }>
				{ label }
			</Link>
		);

	const learnMoreSection = (
		<Stack direction="column" gap="md" align="flex-start">
			<SectionHeader level={ 3 } title={ __( 'Learn more about the program' ) } />
			{ supportGuideLink( KB_APPROVAL_PROCESS_URL, __( 'How does the approval process work?' ) ) }
			{ supportGuideLink( KB_PROFILE_CONTENT_URL, __( 'What can I put on my public profile?' ) ) }
		</Stack>
	);

	const directoryStatusBadges = (
		// The extra block-start padding separates the badges from the item title,
		// which sits closer to plain-text descriptions than to badge chips.
		<Stack direction="column" gap="sm" render={ <span /> } style={ { paddingBlockStart: '4px' } }>
			{ directoryStatuses.map( ( { directory, badge } ) => (
				<Stack gap="sm" align="center" justify="flex-start" render={ <span /> } key={ directory }>
					<StatusBadge
						badge={ badge }
						expertiseUrl={ expertiseUrl }
						recordTracksEvent={ recordTracksEvent }
						shouldUseRouterLink={ shouldUseRouterLink }
					/>
					<Text>{ DIRECTORY_NAMES[ directory ] }</Text>
				</Stack>
			) ) }
		</Stack>
	);

	// The application is completed: at least one directory was approved and published.
	if ( isCompleted ) {
		const approvedCount = directoryStatuses.filter(
			( { badge } ) => badge.key === 'approved'
		).length;

		return (
			<Stack direction="column" gap="2xl">
				<SectionHeader
					title={
						1 === approvedCount
							? __( 'Congratulations! Your agency is now listed in our Partner Directory.' )
							: __( 'Congratulations! Your agency is now listed in our Partner Directories.' )
					}
				/>
				<Card>
					<CardBody>
						<Stack direction="column" gap="xl">
							{ directoryStatuses.map( ( { directory, badge } ) => {
								const brandMeta = getBrandMeta( directory, agency );

								return (
									<IconList.Item
										key={ directory }
										decoration={ brandMeta.icon }
										title={ DIRECTORY_NAMES[ directory ] }
										description={
											badge.key === 'approved' && brandMeta.isAvailable ? (
												<Stack direction="column" gap="xs" align="flex-start" render={ <span /> }>
													<Link openInNewTab href={ brandMeta.url }>
														{ sprintf(
															/* translators: %s is the brand name, e.g. WordPress.com */
															__( '%s Partner Directory' ),
															DIRECTORY_NAMES[ directory ]
														) }
													</Link>
													<Link openInNewTab href={ brandMeta.profileUrl }>
														{ __( 'Your agency’s profile' ) }
													</Link>
												</Stack>
											) : (
												<Stack direction="column" gap="xs" align="flex-start" render={ <span /> }>
													<StatusBadge
														badge={ badge }
														expertiseUrl={ expertiseUrl }
														recordTracksEvent={ recordTracksEvent }
														shouldUseRouterLink={ shouldUseRouterLink }
													/>
													{ badge.key === 'approved' && ! brandMeta.isAvailable && (
														<Text>{ __( 'This Partner Directory is launching soon.' ) }</Text>
													) }
												</Stack>
											)
										}
									/>
								);
							} ) }
						</Stack>
					</CardBody>
				</Card>
				<SectionHeader
					level={ 3 }
					title={ __( 'Edit your agency’s information' ) }
					description={ __(
						'Expand to more Automattic directories by adding products or updating your agency’s profile.'
					) }
					actions={
						<>
							<LinkButton
								variant="secondary"
								size="compact"
								href={ expertiseUrl }
								onClick={ onEditExpertiseClick }
								shouldUseRouterLink={ shouldUseRouterLink }
							>
								{ __( 'Edit expertise' ) }
							</LinkButton>
							<LinkButton
								variant="secondary"
								size="compact"
								href={ profileUrl }
								onClick={ onEditProfileClick }
								shouldUseRouterLink={ shouldUseRouterLink }
							>
								{ __( 'Edit profile' ) }
							</LinkButton>
						</>
					}
				/>
				{ learnMoreSection }
			</Stack>
		);
	}

	return (
		<Stack direction="column" gap="2xl">
			<NotApprovedNotice
				rejectedDirectories={ rejectedDirectories }
				expertiseUrl={ expertiseUrl }
				recordTracksEvent={ recordTracksEvent }
				shouldUseRouterLink={ shouldUseRouterLink }
			/>
			{ showIntro && (
				<SectionHeader
					title={ __( 'Boost your agency’s visibility across Automattic listings.' ) }
					description={ __(
						'List your agency in our Partner Directories. Showcase your skills, attract clients, and grow your business.'
					) }
				/>
			) }
			<Stack direction="column" gap="lg">
				<SectionHeader level={ 3 } title={ __( 'How do I start?' ) } />
				<ActionList>
					<ActionList.ActionItem
						layout={ itemLayout }
						suffixAlignment={
							applicationWasSubmitted && directoryStatuses.length > 0 ? 'top' : undefined
						}
						title={ __( 'Share your expertise' ) }
						description={
							applicationWasSubmitted && directoryStatuses.length > 0
								? directoryStatusBadges
								: __(
										'Pick your agency’s specialties and choose your directories. We’ll review your application.'
									)
						}
						actions={
							<LinkButton
								variant={ applicationWasSubmitted ? 'secondary' : 'primary' }
								size="compact"
								href={ expertiseUrl }
								onClick={ applicationWasSubmitted ? onEditExpertiseClick : onApplyNowClick }
								shouldUseRouterLink={ shouldUseRouterLink }
							>
								{ applicationWasSubmitted ? __( 'Edit expertise' ) : __( 'Apply now' ) }
							</LinkButton>
						}
					/>
					<ActionList.ActionItem
						layout={ itemLayout }
						title={ __( 'Finish adding details to your public profile' ) }
						description={ __(
							'When approved, add details to your agency’s public profile for clients to see.'
						) }
						actions={
							<LinkButton
								variant={
									applicationWasSubmitted && hasDirectoryApproval && ! isProfileComplete
										? 'primary'
										: 'secondary'
								}
								size="compact"
								href={ profileUrl }
								onClick={ onFinishProfileClick }
								disabled={ ! applicationWasSubmitted || ! hasDirectoryApproval }
								shouldUseRouterLink={ shouldUseRouterLink }
							>
								{ isProfileComplete ? __( 'Edit profile' ) : __( 'Finish profile' ) }
							</LinkButton>
						}
					/>
					<ActionList.ActionItem
						layout={ itemLayout }
						title={ __( 'New clients will find you' ) }
						description={ __(
							'Your agency will appear in the Partner Directories you select and get approved for, including WordPress.com, WooCommerce.com, Pressable.com, and Jetpack.com.'
						) }
						actions={
							<Button
								variant={ applicationWasSubmitted ? 'primary' : 'secondary' }
								size="compact"
								onClick={ onPublishProfileClick }
								disabled={
									! applicationWasSubmitted ||
									! hasDirectoryApproval ||
									! isProfileComplete ||
									isPublishingProfile
								}
								isBusy={ isPublishingProfile }
							>
								{ __( 'Publish profile' ) }
							</Button>
						}
					/>
				</ActionList>
			</Stack>
			{ learnMoreSection }
		</Stack>
	);
}
