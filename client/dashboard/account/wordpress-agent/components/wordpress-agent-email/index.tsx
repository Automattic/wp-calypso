import {
	bigSkyPluginQuery,
	sitePostByEmailSettingsMutation,
	sitePostByEmailSettingsQuery,
	sitesQuery,
} from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Notice, Spinner, ToggleControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { useAnalytics } from '../../../../app/analytics';
import { useAuth } from '../../../../app/auth';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import { sitePlansRoute } from '../../../../app-dotcom/routes/sites/site/plans/route';
import { Card, CardBody } from '../../../../components/card';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import RouterLinkButton from '../../../../components/router-link-button';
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
import type { Site } from '@automattic/api-core';
import type { ReactNode } from 'react';

function getErrorMessage( error: unknown, fallback: string ): string {
	return error instanceof Error && error.message ? error.message : fallback;
}

function ViewPlansButton( { site }: { site: Site } ) {
	if ( ! isEnabled( 'dashboard/plans' ) ) {
		return (
			<Button __next40pxDefaultSize variant="primary" href={ getSitePlanUpgradeUrl( site ) }>
				{ __( 'View plans' ) }
			</Button>
		);
	}

	return (
		<RouterLinkButton
			__next40pxDefaultSize
			variant="primary"
			to={ sitePlansRoute.fullPath }
			params={ { siteSlug: site.slug } }
		>
			{ __( 'View plans' ) }
		</RouterLinkButton>
	);
}

function WordPressAgentEmailForSite( { site, sitePicker }: { site: Site; sitePicker: ReactNode } ) {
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

	let content: ReactNode = null;
	if ( isLoading ) {
		content = (
			<div className="wordpress-agent-email__loading">
				<Spinner />
			</div>
		);
	} else if ( error ) {
		content = (
			<Notice status="error" isDismissible={ false }>
				{ getErrorMessage( error, __( 'Could not load this site’s email connection.' ) ) }
			</Notice>
		);
	} else if ( ! isAvailable && isSelfHostedJetpackConnected( site ) ) {
		content = (
			<div className="wordpress-agent-connection__row">
				<SectionHeader
					level={ 3 }
					title={ __( 'Agent email is only available on sites hosted on WordPress.com.' ) }
				/>
			</div>
		);
	} else if ( ! isAvailable ) {
		content = (
			<div className="wordpress-agent-connection__row">
				<SectionHeader
					level={ 3 }
					title={ __( 'Agent email isn’t available on this site’s current plan.' ) }
				/>
				<ViewPlansButton site={ site } />
			</div>
		);
	}

	return (
		<Stack direction="column" gap="lg">
			<Stack direction="row" gap="sm" align="center">
				<ToggleControl
					__nextHasNoMarginBottom
					checked={ Boolean( agentEmailAddress ) }
					disabled={ Boolean( content ) || emailMutation.isPending }
					label={ __( 'Enable WordPress Agent email address' ) }
					onChange={ toggleEmail }
				/>
				{ emailMutation.isPending && <Spinner /> }
			</Stack>
			{ sitePicker }
			{ content }
			{ ! content && agentEmailAddress && (
				<>
					<Notice isDismissible={ false }>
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

	const sitePicker = (
		<PreferencesLoginSiteDropdown
			sites={ sites }
			value={ selectedSite?.ID.toString() ?? '' }
			onChange={ selectSite }
			label={ __( 'Select site' ) }
			isLoading={ sitesResult.isLoading }
		/>
	);

	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<SectionHeader
						level={ 3 }
						title={ __( 'Email' ) }
						description={ __(
							'Send your agent instructions, questions, or content to publish. Each site’s agent has a unique, private email address.'
						) }
					/>
					{ selectedSite ? (
						<WordPressAgentEmailForSite
							key={ selectedSite.ID }
							site={ selectedSite }
							sitePicker={ sitePicker }
						/>
					) : (
						<>
							<ToggleControl
								__nextHasNoMarginBottom
								checked={ false }
								disabled
								label={ __( 'Enable WordPress Agent email address' ) }
								onChange={ () => {} }
							/>
							{ sitePicker }
						</>
					) }
					{ ! sitesResult.isLoading && sites.length === 0 && (
						<Notice status="info" isDismissible={ false }>
							{ __( 'You do not have any sites that can use a WordPress Agent email address.' ) }
						</Notice>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
