import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@wordpress/components';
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
import { Collapsible, Stack } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import { useHelpCenter } from '../../../../../app/help-center';
import { useIntlLocale } from '../../../../../app/locale';
import { ActionList } from '../../../../../components/action-list';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLinkButton from '../../../../../components/router-link-button';
import { SectionHeader } from '../../../../../components/section-header';
import { Text } from '../../../../../components/text';
import { useSuggestedRestorePoint } from '../../../../../sites/jetpack-critical-error/hooks/use-suggested-restore-point';
import {
	getJetpackCriticalErrorMessage,
	getJetpackRecoverySessionErrors,
	isInJetpackCriticalErrorState,
} from '../../../../../sites/jetpack-critical-error/utils';
import { siteTypeSupportsFeature } from '../../../../../sites/utils/type-feature-support';
import { formatDate } from '../../../../../utils/datetime';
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
				error.kind === 'theme'
					? /* translators: %s: theme name and version */
						sprintf( __( 'Suspected theme: %s' ), name )
					: /* translators: %s: plugin name and version */
						sprintf( __( 'Suspected plugin: %s' ), name )
			}
		>
			<Stack direction="column" gap="sm">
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
						<Stack direction="column" gap="xs">
							<Text tone="muted">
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
						</Stack>
					</Collapsible.Panel>
				</Collapsible.Root>
			</Stack>
		</Notice>
	);
};

export default function SiteCriticalErrorScreen( { siteSlug }: { siteSlug: string } ) {
	const { data: site } = useSuspenseQuery( {
		...siteBySlugQuery( siteSlug ),
		refetchInterval: RECOVERY_POLL_INTERVAL_MS,
	} );
	const { setShowHelpCenter } = useHelpCenter();
	const { recordTracksEvent } = useAnalytics();
	const navigate = useNavigate();
	const locale = useIntlLocale();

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
	const suggestedRestorePoint = useSuggestedRestorePoint( site, { enabled: canRestoreFromBackup } );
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
	const isTheme = culprit?.kind === 'theme';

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

	let restoreDescription: string = __(
		'Roll your site back to before the error. Changes made since that backup will be lost.'
	);
	if ( suggestedRestorePoint ) {
		// The site's own time zone can't be read while the site is down.
		const date = formatDate( new Date( suggestedRestorePoint * 1000 ), locale, {
			dateStyle: 'medium',
			timeStyle: 'short',
			timeZone: 'UTC',
			timeZoneName: 'short',
		} );
		restoreDescription = sprintf(
			/* translators: %s: date and time of a backup, e.g. "Dec 24, 2026, 1:00 AM UTC" */
			__(
				'This backup has a different version of the plugin: %s. Changes made since that backup will be lost.'
			),
			date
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
			<Stack direction="column" gap="xl">
				<Stack direction="column" gap="md">
					<SectionHeader level={ 3 } title={ __( 'Get your site back online' ) } />
					<ActionList>
						{ canRestoreFromBackup && (
							<ActionList.ActionItem
								decoration={ <Icon icon={ backup } size={ 24 } /> }
								title={ __( 'Restore from a backup' ) }
								description={ restoreDescription }
								actions={
									<RouterLinkButton
										to={
											suggestedRestorePoint
												? `/sites/${ siteSlug }/backups/${ suggestedRestorePoint }/restore`
												: `/sites/${ siteSlug }/backups`
										}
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
								description={ __(
									'Use the recovery link we emailed to your site’s admin address, or log in.'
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
				</Stack>
				{ showDevelopers && (
					<Stack direction="column" gap="md">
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
					</Stack>
				) }
			</Stack>
		</PageLayout>
	);
}
