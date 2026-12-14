import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button, __experimentalVStack as VStack } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Icon,
	backup,
	chevronDown,
	chevronUp,
	external,
	folder,
	formatListBullets,
	help,
	wordpress,
} from '@wordpress/icons';
import { Collapsible } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import { useHelpCenter } from '../../../../../app/help-center';
import { ActionList } from '../../../../../components/action-list';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../components/section-header';
import { Text } from '../../../../../components/text';
import {
	getJetpackCriticalErrorMessage,
	getJetpackRecoverySessionErrors,
	isInJetpackCriticalErrorState,
} from '../../../../../sites/jetpack-critical-error/utils';
import { siteTypeSupportsFeature } from '../../../../../sites/utils/type-feature-support';
import { hasHostingFeature } from '../../../../../utils/site-features';
import type { JetpackRecoverySessionError } from '@automattic/api-core';
import type { ReactNode } from 'react';

// Poll while the user is on the critical-error screen so we can send them back
// to the overview as soon as the site comes back online.
const RECOVERY_POLL_INTERVAL_MS = 30_000;

const STACK_TRACE_MARKER = 'Stack trace:';

const RecoveryErrorNotice = ( { error }: { error: JetpackRecoverySessionError } ) => {
	const [ isOpen, setIsOpen ] = useState( false );
	const traceIndex = error.message.indexOf( STACK_TRACE_MARKER );
	const hasTrace = traceIndex !== -1;
	const summary = ( hasTrace ? error.message.slice( 0, traceIndex ) : error.message )
		.replace( /\s+/g, ' ' )
		.trim();
	const trace = hasTrace
		? error.message.slice( traceIndex + STACK_TRACE_MARKER.length ).trim()
		: '';
	const name = error.version ? `${ error.slug } (v${ error.version })` : error.slug;

	return (
		<Notice
			variant="error"
			title={
				error.kind === 'themes'
					? /* translators: %s: theme name and version */
						sprintf( __( 'Suspected theme: %s' ), name )
					: /* translators: %s: plugin name and version */
						sprintf( __( 'Suspected plugin: %s' ), name )
			}
		>
			<VStack spacing={ 2 }>
				<Text>{ summary }</Text>
				<Collapsible.Root open={ isOpen } onOpenChange={ setIsOpen }>
					<Collapsible.Trigger
						render={
							<Button
								variant="tertiary"
								size="compact"
								icon={ isOpen ? chevronUp : chevronDown }
								iconPosition="left"
							/>
						}
					>
						{ __( 'Error details' ) }
					</Collapsible.Trigger>
					<Collapsible.Panel>
						<VStack spacing={ 1 }>
							<Text variant="muted">
								{ sprintf(
									/* translators: 1: file path, 2: line number */
									__( '%1$s:%2$d' ),
									error.file,
									error.line
								) }
							</Text>
							{ trace && (
								<div
									style={ {
										fontFamily: 'monospace',
										whiteSpace: 'pre-wrap',
										overflowWrap: 'anywhere',
									} }
								>
									{ trace }
								</div>
							) }
						</VStack>
					</Collapsible.Panel>
				</Collapsible.Root>
			</VStack>
		</Notice>
	);
};

const SiteCriticalError = ( { siteSlug }: { siteSlug: string } ) => {
	const { data: site } = useSuspenseQuery( {
		...siteBySlugQuery( siteSlug ),
		refetchInterval: RECOVERY_POLL_INTERVAL_MS,
	} );
	const { setShowHelpCenter } = useHelpCenter();
	const { recordTracksEvent } = useAnalytics();
	const navigate = useNavigate();

	const isAdmin = !! site.capabilities?.manage_options;
	const canAccessPhpLogs =
		isAdmin &&
		siteTypeSupportsFeature( site, 'logs' ) &&
		hasHostingFeature( site, HostingFeatures.LOGS );
	// Deliberately ignores the plan: the SFTP/SSH settings page upsells sites that lack the feature.
	const canViewSftpSshSettingsRoute = isAdmin && siteTypeSupportsFeature( site, 'settingsServer' );
	const canRestoreFromBackup =
		isAdmin &&
		siteTypeSupportsFeature( site, 'backups' ) &&
		hasHostingFeature( site, HostingFeatures.BACKUPS_SELF_SERVE );
	const hasRecovered = ! isInJetpackCriticalErrorState( site );

	useEffect( () => {
		recordTracksEvent( 'calypso_dashboard_critical_error_impression' );
	}, [ recordTracksEvent ] );

	useEffect( () => {
		if ( hasRecovered ) {
			navigate( {
				to: '/sites/$siteSlug',
				params: { siteSlug },
				replace: true,
				viewTransition: false,
			} );
		}
	}, [ hasRecovered, navigate, siteSlug ] );

	const recoveryErrors = isAdmin ? getJetpackRecoverySessionErrors( site ) : [];
	const culprit = recoveryErrors[ 0 ];
	const isTheme = culprit?.kind === 'themes';

	let description: ReactNode = getJetpackCriticalErrorMessage( site );
	if ( culprit ) {
		description = createInterpolateElement(
			isTheme
				? // translators: <slug/> is the slug of the theme that caused the error.
					__(
						'A critical error in the <slug/> theme is stopping your site from loading. Try the steps below to get it back online.'
					)
				: // translators: <slug/> is the slug of the plugin that caused the error.
					__(
						'A critical error in the <slug/> plugin is stopping your site from loading. Try the steps below to get it back online.'
					),
			{ slug: <strong>{ culprit.slug }</strong> }
		);
	}

	const showDevelopers =
		recoveryErrors.length > 0 || canAccessPhpLogs || canViewSftpSshSettingsRoute;

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Your site cannot currently be reached' ) }
					description={ description }
				/>
			}
			size="small"
		>
			<VStack spacing={ 6 }>
				<VStack spacing={ 3 }>
					<SectionHeader level={ 3 } title={ __( 'Get your site back online' ) } />
					<ActionList>
						{ canRestoreFromBackup && (
							<ActionList.ActionItem
								decoration={ <Icon icon={ backup } size={ 24 } /> }
								title={ __( 'Restore from a backup' ) }
								description={ __(
									'Roll your site back to before the error. Changes made since that backup will be lost.'
								) }
								actions={
									<RouterLinkButton
										to={ `/sites/${ siteSlug }/backups` }
										variant="primary"
										size="compact"
										onClick={ () =>
											recordTracksEvent( 'calypso_dashboard_critical_error_restore_backup_click' )
										}
									>
										{ __( 'Restore from a backup' ) }
									</RouterLinkButton>
								}
							/>
						) }
						{ isAdmin && (
							<ActionList.ActionItem
								decoration={ <Icon icon={ wordpress } size={ 24 } /> }
								title={ isTheme ? __( 'Switch the theme' ) : __( 'Deactivate the plugin' ) }
								description={ createInterpolateElement(
									isTheme
										? // translators: <strong> wraps the sentence about the emailed recovery link.
											__(
												'Log in to WP Admin and switch to a different theme. Can’t log in? <strong>Use the recovery link we emailed to your site’s admin address; it opens WP Admin with the theme paused.</strong>'
											)
										: // translators: <strong> wraps the sentence about the emailed recovery link.
											__(
												'Log in to WP Admin and deactivate it. Can’t log in? <strong>Use the recovery link we emailed to your site’s admin address; it opens WP Admin with the plugin paused.</strong>'
											),
									{ strong: <strong /> }
								) }
								actions={
									site.options?.admin_url ? (
										<Button
											variant="secondary"
											size="compact"
											href={ site.options.admin_url }
											target="_blank"
											rel="noopener noreferrer"
											icon={ external }
											iconPosition="right"
										>
											{ __( 'Open WP Admin' ) }
										</Button>
									) : null
								}
							/>
						) }
						<ActionList.ActionItem
							decoration={ <Icon icon={ help } size={ 24 } /> }
							title={ __( 'Contact support' ) }
							description={ __( 'We’ll help you get your site back online.' ) }
							actions={
								<Button
									variant="secondary"
									size="compact"
									onClick={ () => {
										recordTracksEvent( 'calypso_dashboard_critical_error_contact_support_click' );
										setShowHelpCenter( true );
									} }
								>
									{ __( 'Contact support' ) }
								</Button>
							}
						/>
					</ActionList>
				</VStack>
				{ showDevelopers && (
					<VStack spacing={ 3 }>
						<SectionHeader level={ 3 } title={ __( 'For developers' ) } />
						{ recoveryErrors.map( ( error, index ) => (
							<RecoveryErrorNotice
								key={ `${ error.kind }-${ error.slug }-${ index }` }
								error={ error }
							/>
						) ) }
						{ ( canAccessPhpLogs || canViewSftpSshSettingsRoute ) && (
							<ActionList>
								{ canAccessPhpLogs && (
									<ActionList.ActionItem
										decoration={ <Icon icon={ formatListBullets } size={ 24 } /> }
										title={ __( 'PHP logs' ) }
										description={ __( 'Locate any fatal errors on your site.' ) }
										actions={
											<RouterLinkButton
												to={ `/sites/${ siteSlug }/logs/php` }
												search={ { severity: 'Fatal error' } }
												variant="secondary"
												size="compact"
											>
												{ __( 'Review the PHP logs' ) }
											</RouterLinkButton>
										}
									/>
								) }
								{ canViewSftpSshSettingsRoute && (
									<ActionList.ActionItem
										decoration={ <Icon icon={ folder } size={ 24 } /> }
										title={ __( 'SFTP/SSH' ) }
										description={ __( 'Edit the files responsible for the error.' ) }
										actions={
											<RouterLinkButton
												to={ `/sites/${ siteSlug }/settings/sftp-ssh` }
												variant="secondary"
												size="compact"
												onClick={ () =>
													recordTracksEvent( 'calypso_dashboard_critical_error_sftp_click', {
														has_sftp_feature: hasHostingFeature( site, HostingFeatures.SFTP ),
													} )
												}
											>
												{ __( 'Connect over SFTP/SSH' ) }
											</RouterLinkButton>
										}
									/>
								) }
							</ActionList>
						) }
					</VStack>
				) }
			</VStack>
		</PageLayout>
	);
};

export default SiteCriticalError;
