import { HostingFeatures, type Site } from '@automattic/api-core';
import {
	bigSkyPluginMutation,
	bigSkyPluginQuery,
	sitePostByEmailSettingsMutation,
	sitePostByEmailSettingsQuery,
} from '@automattic/api-queries';
import config from '@automattic/calypso-config';
import { useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import {
	__experimentalText as Text,
	Button,
	Icon,
	ToggleControl,
	Tooltip,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { brush, check, comment, envelope, help, image, termDescription } from '@wordpress/icons';
import { Badge, Stack } from '@wordpress/ui';
import { useState } from 'react';
import TelegramLogo from 'calypso/assets/images/logos/telegram.svg';
import ChannelTitle from '../../../../account/wordpress-agent/components/channel-title';
import { useAnalytics } from '../../../../app/analytics';
import { useHelpCenter } from '../../../../app/help-center';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { Card, CardBody, CardFooter } from '../../../../components/card';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import ConfirmModal from '../../../../components/confirm-modal';
import InlineSupportLink from '../../../../components/inline-support-link';
import Notice from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import SummaryButton from '../../../../components/summary-button';
import { SummaryButtonList } from '../../../../components/summary-button-list';
import { ThemedIllustration } from '../../../../components/themed-illustration';
import {
	getAgentEmailAddress,
	getAgentEmailVCardDataUrl,
	getAgentEmailVCardFileName,
} from '../../../../utils/wordpress-agent-email';
import upsellIllustrationDarkUrl from '../../../ai-tools/images/upsell-illustration-dark.svg';
import upsellIllustrationUrl from '../../../ai-tools/images/upsell-illustration.svg';
import { FreePlanTrialOfferNotice } from '../../../free-plan-trial/components/free-plan-trial-offer-notice';
import { useShouldShowFreePlanTrialOffer } from '../../../free-plan-trial/hooks/use-should-show-free-plan-trial-offer';
import UpsellCallout from '../../../hosting-features/components/hosting-feature-upsell-callout';

import './style.scss';

const features = [
	__( 'Get answers where you work so you‘re unstuck faster' ),
	__( 'Update your site design with less effort' ),
	__( 'Draft and revise content in one place' ),
	__( 'Create beautiful images without leaving WordPress' ),
];

const upgradeRequiredText = __( 'Upgrade your plan to enable this setting.' );
const upgradeRequiredBadge = { text: __( 'Upgrade required' ), intent: 'informational' as const };

function UpgradeRequiredBadge() {
	return (
		<Tooltip text={ upgradeRequiredText } placement="top">
			<Badge intent={ upgradeRequiredBadge.intent }>{ upgradeRequiredBadge.text }</Badge>
		</Tooltip>
	);
}

const TELEGRAM_CONNECTION_PATH = '/me/ai-agents/wordpress-agent';

function EmailAssistantCard( {
	site,
	recordTracksEvent,
	isAgentEnabled = false,
	disabled = false,
}: {
	site: Site;
	recordTracksEvent: ReturnType< typeof useAnalytics >[ 'recordTracksEvent' ];
	isAgentEnabled?: boolean;
	disabled?: boolean;
} ) {
	const { data: postByEmailSettings, isLoading: isPostByEmailSettingsLoading } = useQuery( {
		...sitePostByEmailSettingsQuery( site ),
		enabled: ! disabled,
	} );
	const agentEmailAddress = getAgentEmailAddress( postByEmailSettings?.post_by_email_address );
	const isAgentEmailEnabled = !! agentEmailAddress;
	const vCardHref = agentEmailAddress
		? getAgentEmailVCardDataUrl( site.slug, agentEmailAddress )
		: undefined;
	const vCardFileName = getAgentEmailVCardFileName( site.slug );

	const emailAddressMutation = useMutation(
		withSnackbar( sitePostByEmailSettingsMutation( site ), {
			success: __( 'WordPress Agent email address settings saved.' ),
			error: __( 'Failed to save WordPress Agent email address settings.' ),
		} )
	);
	const isEmailAddressActionDisabled =
		disabled || isPostByEmailSettingsLoading || emailAddressMutation.isPending;

	const handleEmailAddressToggle = ( enabled: boolean ) => {
		emailAddressMutation.mutate(
			{
				post_by_email_address: enabled ? 'create' : 'delete',
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_ai_tool_email_agent_toggled', {
						enabled,
						site_id: site.ID,
					} );
				},
			}
		);
	};

	const handleRegenerateAddress = () => {
		emailAddressMutation.mutate(
			{
				post_by_email_address: 'regenerate',
			},
			{
				onSuccess: () => {
					recordTracksEvent( 'calypso_dashboard_ai_tool_email_agent_regenerated', {
						site_id: site.ID,
					} );
				},
			}
		);
	};

	const handleCopyAddress = () => {
		recordTracksEvent( 'calypso_dashboard_ai_tool_email_agent_copied', {
			site_id: site.ID,
		} );
	};

	const handleAddToContacts = () => {
		recordTracksEvent( 'calypso_dashboard_ai_tool_email_agent_vcard_downloaded', {
			site_id: site.ID,
		} );
	};

	return (
		<Card className={ disabled ? 'ai-tools-settings__locked-card' : undefined }>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						title={
							<ChannelTitle icon={ <Icon icon={ envelope } size={ 20 } /> }>
								{ __( 'Chat via email' ) }
							</ChannelTitle>
						}
						description={ __( 'Email this site’s WordPress Agent using a private address.' ) }
						actions={ disabled ? <UpgradeRequiredBadge /> : undefined }
						level={ 3 }
					/>
					<ToggleControl
						__nextHasNoMarginBottom
						checked={ isAgentEmailEnabled }
						disabled={ isEmailAddressActionDisabled }
						label={ __( 'Enable WordPress Agent email address' ) }
						onChange={ handleEmailAddressToggle }
					/>
					{ ( isAgentEnabled || isAgentEmailEnabled ) && (
						<Notice>
							{ __(
								'Enabling this also enables Post by Email. Disabling it deletes the Post by Email address, so both Post by Email and this WordPress Agent address will stop working.'
							) }
						</Notice>
					) }
					{ agentEmailAddress && (
						<Stack direction="column" gap="md">
							<ClipboardInputControl
								label={ __( 'WordPress Agent email address' ) }
								value={ agentEmailAddress }
								readOnly
								onCopy={ handleCopyAddress }
							/>
							<Stack gap="sm" align="center" justify="flex-start">
								<Button
									__next40pxDefaultSize
									variant="secondary"
									href={ vCardHref }
									download={ vCardFileName }
									onClick={ handleAddToContacts }
								>
									{ __( 'Add to contacts' ) }
								</Button>
								<Button
									__next40pxDefaultSize
									variant="secondary"
									isBusy={ emailAddressMutation.isPending }
									disabled={ isEmailAddressActionDisabled }
									onClick={ handleRegenerateAddress }
								>
									{ __( 'Regenerate address' ) }
								</Button>
							</Stack>
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}

/**
 * Returns the WordPress Agent description for a site's page header, or nothing when the site's plan doesn't include it.
 */
export function getWordPressAgentDescription( isAvailable: boolean ) {
	return isAvailable
		? createInterpolateElement(
				__(
					'Create content, transform designs, generate images, and get instant help with AI. <learnMoreLink />'
				),
				{
					learnMoreLink: <InlineSupportLink supportContext="ai-tools" />,
				}
			)
		: undefined;
}

/**
 * Renders a site's WordPress Agent settings: its switch, plan upsell, email address, Telegram link and ways to get started.
 */
export default function SiteWordPressAgentSettings( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { data: pluginStatus } = useSuspenseQuery( bigSkyPluginQuery( site.ID ) );
	const showFreePlanTrialOffer = useShouldShowFreePlanTrialOffer( site );

	const isEnabled = pluginStatus?.enabled ?? false;
	const isAvailable = pluginStatus?.available ?? false;
	const isFreeTrial = pluginStatus?.on_free_trial ?? false;

	const [ isConfirmModalOpen, setIsConfirmModalOpen ] = useState( false );

	const { setShowHelpCenter, setNavigateToRoute } = useHelpCenter();

	const mutation = useMutation(
		withSnackbar( bigSkyPluginMutation( site.ID ), {
			success: ! isEnabled ? __( 'WordPress Agent enabled.' ) : __( 'WordPress Agent disabled.' ),
			error: __( 'Failed to save WordPress Agent settings.' ),
		} )
	);

	const handleToggle = ( enable: boolean ) => {
		if ( ! enable && isFreeTrial && ! isConfirmModalOpen ) {
			setIsConfirmModalOpen( true );
			return;
		}

		if ( enable ) {
			recordTracksEvent( 'calypso_dashboard_ai_tool_ai_assistant_enabled' );
		} else {
			recordTracksEvent( 'calypso_dashboard_ai_tool_ai_assistant_disabled' );
		}

		mutation.mutate(
			{ enable },
			{
				onSuccess: () => {
					setIsConfirmModalOpen( false );
				},
			}
		);
	};

	return (
		<>
			{ ! isAvailable && showFreePlanTrialOffer && (
				<FreePlanTrialOfferNotice site={ site } surface="ai-tools" />
			) }
			{ ! isAvailable && ! showFreePlanTrialOffer && (
				<UpsellCallout
					site={ site }
					feature={ HostingFeatures.BIG_SKY }
					upsellId="ai-tools"
					upsellPlanRequirement="any"
					upsellTitle={ __( 'Your dream site is just a prompt away' ) }
					upsellDescription={ __(
						'Get WordPress Agent to help you build, edit, and redesign your site with ease.'
					) }
					upsellIcon={ comment }
					upsellImage={
						<ThemedIllustration
							light={ upsellIllustrationUrl }
							dark={ upsellIllustrationDarkUrl }
						/>
					}
				/>
			) }
			<Card className={ ! isAvailable ? 'ai-tools-settings__locked-card' : undefined }>
				<CardBody>
					<Stack direction="column" gap="lg">
						<SectionHeader
							title={ __( 'WordPress Agent' ) }
							description={ __( 'Helps with site setup, content, design, and more.' ) }
							actions={ ! isAvailable ? <UpgradeRequiredBadge /> : undefined }
							level={ 3 }
						/>
						<ToggleControl
							__nextHasNoMarginBottom
							checked={ isEnabled }
							disabled={ ! isAvailable || mutation.isPending }
							label={ __( 'Enable WordPress Agent' ) }
							onChange={ handleToggle }
						/>
					</Stack>
				</CardBody>
				{ ! isEnabled && (
					<CardFooter className="ai-tools-settings__features-footer">
						<Stack
							direction="column"
							gap="xs"
							render={ <ul /> }
							style={ { padding: 0, margin: 0 } }
						>
							{ features.map( ( feature, i ) => (
								<Stack gap="md" align="center" justify="flex-start" render={ <li /> } key={ i }>
									<Icon
										icon={ check }
										style={ {
											flexShrink: 0,
											alignSelf: 'flex-start',
											color: 'var(--dashboard__foreground-color-success)',
										} }
									/>
									<Text>{ feature }</Text>
								</Stack>
							) ) }
						</Stack>
					</CardFooter>
				) }
			</Card>
			<EmailAssistantCard
				site={ site }
				recordTracksEvent={ recordTracksEvent }
				isAgentEnabled={ isEnabled }
				disabled={ ! isAvailable }
			/>
			{ config.isEnabled( 'dolly/telegram' ) && (
				<div className={ ! isAvailable ? 'ai-tools-settings__locked-card' : undefined }>
					<SummaryButton
						href={ TELEGRAM_CONNECTION_PATH }
						title={ __( 'Message on Telegram' ) }
						description={ __(
							'Connect your WordPress.com account to Telegram. This connection is shared across multiple sites.'
						) }
						decoration={ <img src={ TelegramLogo } alt="" width={ 24 } height={ 24 } /> }
						onClick={ () => {
							recordTracksEvent( 'calypso_dashboard_ai_tool_connect_telegram_click', {
								site_id: site.ID,
							} );
						} }
						badges={ ! isAvailable ? [ upgradeRequiredBadge ] : undefined }
						disabled={ ! isAvailable }
					/>
				</div>
			) }
			{ isFreeTrial && (
				<ConfirmModal
					isOpen={ isConfirmModalOpen }
					onCancel={ () => setIsConfirmModalOpen( false ) }
					onConfirm={ () => handleToggle( false ) }
					confirmButtonProps={ {
						label: __( 'Disable WordPress Agent' ),
						isBusy: mutation.isPending,
						disabled: mutation.isPending,
					} }
				>
					{ __(
						'You are on a free trial. If you disable WordPress Agent, you will not be able to turn it back on without a paid plan.'
					) }
				</ConfirmModal>
			) }
			{ isEnabled && (
				<Stack
					direction="column"
					gap="md"
					className={ ! isAvailable ? 'ai-tools-settings__locked-card' : undefined }
				>
					<SectionHeader
						title={ __( 'Ways to get started' ) }
						actions={ ! isAvailable ? <UpgradeRequiredBadge /> : undefined }
						level={ 3 }
					/>
					<SummaryButtonList>
						<SummaryButton
							title={ __( 'Get answers' ) }
							decoration={ <Icon icon={ help } /> }
							badges={ ! isAvailable ? [ upgradeRequiredBadge ] : undefined }
							disabled={ ! isAvailable }
							onClick={ () => {
								recordTracksEvent( 'calypso_dashboard_ai_tool_get_answers_click' );
								setNavigateToRoute( '/odie' );
								setShowHelpCenter( true );
							} }
						/>
						<SummaryButton
							href={ `${ site.options?.admin_url }site-editor.php?canvas=edit` }
							title={ __( 'Update your site design' ) }
							decoration={ <Icon icon={ brush } /> }
							badges={ ! isAvailable ? [ upgradeRequiredBadge ] : undefined }
							disabled={ ! isAvailable }
							onClick={ () => {
								recordTracksEvent( 'calypso_dashboard_ai_tool_edit_site_click' );
							} }
						/>
						<SummaryButton
							href={ `${ site.options?.admin_url }post-new.php` }
							title={ __( 'Draft and revise content' ) }
							decoration={ <Icon icon={ termDescription } /> }
							badges={ ! isAvailable ? [ upgradeRequiredBadge ] : undefined }
							disabled={ ! isAvailable }
							onClick={ () => {
								recordTracksEvent( 'calypso_dashboard_ai_tool_draft_post_click' );
							} }
						/>
						<SummaryButton
							href={ `${ site.options?.admin_url }upload.php?ai-assistant` }
							title={ __( 'Create beautiful images' ) }
							decoration={ <Icon icon={ image } /> }
							badges={ ! isAvailable ? [ upgradeRequiredBadge ] : undefined }
							disabled={ ! isAvailable }
							onClick={ () => {
								recordTracksEvent( 'calypso_dashboard_ai_tool_create_images_click' );
							} }
						/>
					</SummaryButtonList>
				</Stack>
			) }
		</>
	);
}
