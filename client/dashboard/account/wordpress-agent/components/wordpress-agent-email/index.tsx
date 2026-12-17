import {
	bigSkyPluginQuery,
	sitePostByEmailSettingsMutation,
	sitePostByEmailSettingsQuery,
	sitesQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Icon, Spinner, ToggleControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { envelope } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { sitePlansRoute } from '../../../../app-dotcom/routes/sites/site/plans/route';
import { Card, CardBody } from '../../../../components/card';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import {
	Notice,
	NoticeActionLinkButton,
	RouterNoticeActionLinkButton,
} from '../../../../components/notice';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import { isSelfHostedJetpackConnected } from '../../../../utils/site-types';
import { getSitePlanUpgradeUrl } from '../../../../utils/site-url';
import {
	getAgentEmailAddress,
	getAgentEmailVCardDataUrl,
	getAgentEmailVCardFileName,
} from '../../../../utils/wordpress-agent-email';
import PreferencesLoginSiteDropdown from '../../../components/site-dropdown';
import ChannelTitle from '../channel-title';
import type { Site } from '@automattic/api-core';

function getErrorMessage( error: unknown, fallback: string ): string {
	return error instanceof Error && error.message ? error.message : fallback;
}

function ViewPlansAction( { site }: { site: Site } ) {
	if ( ! isEnabled( 'dashboard/plans' ) ) {
		return (
			<NoticeActionLinkButton variant="solid" href={ getSitePlanUpgradeUrl( site ) }>
				{ __( 'View plans' ) }
			</NoticeActionLinkButton>
		);
	}

	return (
		<RouterNoticeActionLinkButton
			variant="solid"
			to={ sitePlansRoute.fullPath }
			params={ { siteSlug: site.slug } }
		>
			{ __( 'View plans' ) }
		</RouterNoticeActionLinkButton>
	);
}

/**
 * The switch that turns a site's agent email address on or off, replaced by a spinner while busy.
 */
function EmailToggle( {
	checked = false,
	disabled = true,
	isBusy = false,
	onChange = () => {},
}: {
	checked?: boolean;
	disabled?: boolean;
	isBusy?: boolean;
	onChange?: ( enabled: boolean ) => void;
} ) {
	const label = __( 'Enable WordPress Agent email address' );

	if ( isBusy ) {
		return (
			<div className="wordpress-agent-email__toggle-loading">
				<span className="wordpress-agent-email__toggle-spinner">
					<Spinner />
				</span>
				<span>{ label }</span>
			</div>
		);
	}

	return (
		<ToggleControl
			__nextHasNoMarginBottom
			checked={ checked }
			disabled={ disabled }
			label={ label }
			onChange={ onChange }
		/>
	);
}

function WordPressAgentEmailForSite( { site }: { site: Site } ) {
	const { recordTracksEvent } = useAnalytics();
	const { user } = useAuth();
	const pluginQuery = useQuery( bigSkyPluginQuery( site.ID ) );
	const isAvailable = pluginQuery.data?.available === true;
	const settingsQuery = useQuery( {
		...sitePostByEmailSettingsQuery( site ),
		enabled: isAvailable,
	} );
	const emailMutation = useMutation(
		withSnackbar( sitePostByEmailSettingsMutation( site ), {
			success: __( 'WordPress Agent email address settings saved.' ),
			error: __( 'Failed to save WordPress Agent email address settings.' ),
		} )
	);

	const agentEmailAddress = getAgentEmailAddress( settingsQuery.data?.post_by_email_address );
	const vCardHref = agentEmailAddress
		? getAgentEmailVCardDataUrl( site.slug, agentEmailAddress )
		: undefined;
	const vCardFileName = getAgentEmailVCardFileName( site.slug );
	const error = pluginQuery.error || settingsQuery.error || emailMutation.error;
	const isLoading = pluginQuery.isLoading || ( isAvailable && settingsQuery.isLoading );

	const toggleEmail = ( enabled: boolean ) => {
		emailMutation.mutate(
			{ post_by_email_address: enabled ? 'create' : 'delete' },
			{
				onSuccess: () => {
					recordTracksEvent(
						enabled
							? 'calypso_wordpress_agent_email_enabled'
							: 'calypso_wordpress_agent_email_disabled',
						{ site_id: site.ID }
					);
				},
			}
		);
	};

	const isSelfHosted = ! isAvailable && isSelfHostedJetpackConnected( site );
	const needsUpgrade =
		! pluginQuery.isLoading && ! pluginQuery.error && ! isAvailable && ! isSelfHosted;

	return (
		<Stack direction="column" gap="lg">
			<EmailToggle
				checked={ Boolean( agentEmailAddress ) }
				disabled={ ! isAvailable || isLoading || Boolean( error ) || emailMutation.isPending }
				isBusy={ isLoading || emailMutation.isPending }
				onChange={ toggleEmail }
			/>
			{ error && (
				<Notice variant="error">
					{ getErrorMessage( error, __( 'Could not load this site’s email connection.' ) ) }
				</Notice>
			) }
			{ needsUpgrade && (
				<Notice actions={ <ViewPlansAction site={ site } /> }>
					{ __( 'Agent email isn’t available on this site’s current plan.' ) }
				</Notice>
			) }
			{ isSelfHosted && ! pluginQuery.isLoading && (
				<Notice>{ __( 'Agent email is only available on sites hosted on WordPress.com.' ) }</Notice>
			) }
			{ ! isLoading && ! error && agentEmailAddress && (
				<>
					<Notice>
						{ __(
							'Enabling this also enables Post by Email. Disabling it deletes the Post by Email address, so both Post by Email and this WordPress Agent address will stop working.'
						) }
					</Notice>
					<div className="wordpress-agent-email__address-row">
						<ClipboardInputControl
							label={ __( 'Agent email' ) }
							value={ agentEmailAddress }
							readOnly
							onCopy={ () => {
								recordTracksEvent( 'calypso_wordpress_agent_email_address_copied', {
									site_id: site.ID,
								} );
							} }
						/>
						<Button
							__next40pxDefaultSize
							variant="secondary"
							href={ vCardHref }
							download={ vCardFileName }
							onClick={ () => {
								recordTracksEvent( 'calypso_wordpress_agent_email_vcard_downloaded', {
									site_id: site.ID,
								} );
							} }
						>
							{ __( 'Add to contacts' ) }
						</Button>
					</div>
					<Text as="p" variant="muted" className="wordpress-agent-email__sender">
						{ createInterpolateElement( __( 'Your agent only replies to <email />.' ), {
							email: <strong>{ user.email }</strong>,
						} ) }
					</Text>
				</>
			) }
		</Stack>
	);
}

export default function WordPressAgentEmail() {
	const { recordTracksEvent } = useAnalytics();
	const sitesResult = useQuery(
		sitesQuery( 'all', { site_visibility: 'visible', include_a8c_owned: false } )
	);
	const sites =
		( sitesResult.data as Site[] | undefined )?.filter(
			( site ) => site.capabilities?.manage_options !== false
		) ?? [];
	const [ selectedSiteId, setSelectedSiteId ] = useState< string | null >( null );
	const selectedSite =
		sites.find( ( site ) => site.ID.toString() === selectedSiteId ) ?? sites[ 0 ];

	const selectSite = ( siteId: string | null | undefined ) => {
		if ( ! siteId ) {
			return;
		}

		setSelectedSiteId( siteId );
		recordTracksEvent( 'calypso_wordpress_agent_email_site_selected', {
			site_id: Number( siteId ),
		} );
	};

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						level={ 3 }
						title={
							<ChannelTitle icon={ <Icon icon={ envelope } size={ 20 } /> }>
								{ __( 'Chat via email' ) }
							</ChannelTitle>
						}
						description={ __(
							'Send your agent instructions, questions, or content to publish. Each site’s agent has a unique, private email address.'
						) }
					/>
					<PreferencesLoginSiteDropdown
						sites={ sites }
						value={ selectedSite?.ID.toString() ?? '' }
						onChange={ selectSite }
						label={ __( 'Select site' ) }
						isLoading={ sitesResult.isLoading }
					/>
					{ selectedSite ? (
						<WordPressAgentEmailForSite key={ selectedSite.ID } site={ selectedSite } />
					) : (
						<EmailToggle isBusy={ sitesResult.isLoading } />
					) }
					{ ! sitesResult.isLoading && sites.length === 0 && (
						<Notice>
							{ __( 'You do not have any sites that can use a WordPress Agent email address.' ) }
						</Notice>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
