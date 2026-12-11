import { HostingFeatures } from '@automattic/api-core';
import { siteBySlugQuery } from '@automattic/api-queries';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
	Button,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, envelope, folder, formatListBullets, help, wordpress } from '@wordpress/icons';
import { Collapsible, Link } from '@wordpress/ui';
import { Fragment, useEffect } from 'react';
import { useAnalytics } from '../../../../../app/analytics';
import { useHelpCenter } from '../../../../../app/help-center';
import { Card, CardBody, CardDivider } from '../../../../../components/card';
import { Notice } from '../../../../../components/notice';
import { PageHeader } from '../../../../../components/page-header';
import PageLayout from '../../../../../components/page-layout';
import RouterLink from '../../../../../components/router-link';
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
import type { ReactElement, ReactNode } from 'react';

type Item = {
	icon: ReactElement;
	text: ReactNode;
};

// Poll while the user is on the critical-error screen so we can send them back
// to the overview as soon as the site comes back online.
const RECOVERY_POLL_INTERVAL_MS = 30_000;

const STACK_TRACE_MARKER = 'Stack trace:';

const RecoveryErrorNotice = ( { error }: { error: JetpackRecoverySessionError } ) => {
	const traceIndex = error.message.indexOf( STACK_TRACE_MARKER );
	const hasTrace = traceIndex !== -1;
	const summary = ( hasTrace ? error.message.slice( 0, traceIndex ) : error.message )
		.replace( /\s+/g, ' ' )
		.trim();
	const trace = hasTrace
		? error.message.slice( traceIndex + STACK_TRACE_MARKER.length ).trim()
		: '';

	return (
		<VStack spacing={ 3 }>
			<SectionHeader
				level={ 3 }
				title={ error.kind === 'themes' ? __( 'Suspected theme' ) : __( 'Suspected plugin' ) }
			/>
			<Notice variant="error">
				<VStack spacing={ 2 }>
					<Text weight={ 500 }>
						{ error.version ? `${ error.slug } (v${ error.version })` : error.slug }
					</Text>
					<Text>{ summary }</Text>
					<Collapsible.Root>
						<Collapsible.Trigger>{ __( 'Error details' ) }</Collapsible.Trigger>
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
									<div style={ { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }>
										{ trace }
									</div>
								) }
							</VStack>
						</Collapsible.Panel>
					</Collapsible.Root>
				</VStack>
			</Notice>
		</VStack>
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

	const message = getJetpackCriticalErrorMessage( site );
	const recoveryErrors = isAdmin ? getJetpackRecoverySessionErrors( site ) : [];

	const items: Item[] = [];
	if ( isAdmin ) {
		items.push( {
			icon: envelope,
			text: createInterpolateElement(
				// translators: <q/> is the search phrase to use in the email inbox.
				__(
					'Search your admin email inbox for the keyword <q/> for troubleshooting instructions.'
				),
				{ q: <strong>{ __( 'critical error' ) }</strong> }
			),
		} );
	}
	if ( isAdmin && site.options?.admin_url ) {
		items.push( {
			icon: wordpress,
			text: createInterpolateElement(
				// translators: <a/> is a link to the site's wp-admin with the text "Log in to your site's admin"
				__(
					'<a>Log in to your site’s admin</a> to deactivate the plugin. Can’t log in? Use the recovery link we emailed to your site’s admin address.'
				),
				{
					a: <Link openInNewTab href={ site.options.admin_url } children={ null } />,
				}
			),
		} );
	}
	if ( canAccessPhpLogs ) {
		items.push( {
			icon: formatListBullets,
			text: createInterpolateElement(
				// translators: <phpLogsLink/> is a link to the PHP logs page with the text "Review the PHP logs"
				__( '<phpLogsLink/> to locate any fatal errors on your site.' ),
				{
					phpLogsLink: (
						<RouterLink
							to={ `/sites/${ siteSlug }/logs/php` }
							search={ { severity: 'Fatal error' } }
						>
							{ __( 'Review the PHP logs' ) }
						</RouterLink>
					),
				}
			),
		} );
	}
	if ( canViewSftpSshSettingsRoute ) {
		items.push( {
			icon: folder,
			text: createInterpolateElement(
				// translators: <sftpLink/> is a link to the SFTP/SSH settings page with the text "Connect over SFTP/SSH"
				__( '<sftpLink/> to edit the files responsible for the error.' ),
				{
					sftpLink: (
						<RouterLink
							to={ `/sites/${ siteSlug }/settings/sftp-ssh` }
							onClick={ () =>
								recordTracksEvent( 'calypso_dashboard_critical_error_sftp_click', {
									has_sftp_feature: hasHostingFeature( site, HostingFeatures.SFTP ),
								} )
							}
						>
							{ __( 'Connect over SFTP/SSH' ) }
						</RouterLink>
					),
				}
			),
		} );
	}
	items.push( {
		icon: help,
		text: createInterpolateElement(
			__( '<button>Contact WordPress.com support</button> and we will help you get back online.' ),
			{
				button: (
					<Button
						variant="link"
						onClick={ () => {
							recordTracksEvent( 'calypso_dashboard_critical_error_contact_support_click' );
							setShowHelpCenter( true );
						} }
					/>
				),
			}
		),
	} );

	return (
		<PageLayout
			header={
				<PageHeader
					title={ __( 'Your site cannot currently be reached' ) }
					description={ message }
					actions={
						canRestoreFromBackup && (
							<RouterLinkButton
								to={ `/sites/${ siteSlug }/backups` }
								variant="primary"
								__next40pxDefaultSize
								onClick={ () =>
									recordTracksEvent( 'calypso_dashboard_critical_error_restore_backup_click' )
								}
							>
								{ __( 'Restore from a backup' ) }
							</RouterLinkButton>
						)
					}
				/>
			}
			size="small"
		>
			<VStack spacing={ 4 }>
				{ recoveryErrors.map( ( error, index ) => (
					<RecoveryErrorNotice
						key={ `${ error.kind }-${ error.slug }-${ index }` }
						error={ error }
					/>
				) ) }
				<VStack spacing={ 3 }>
					<SectionHeader level={ 3 } title={ __( 'What you can try next' ) } />
					<Card>
						{ items.map( ( item, index ) => (
							<Fragment key={ index }>
								<CardBody>
									<HStack spacing={ 3 } alignment="center" justify="flex-start">
										<Icon icon={ item.icon } size={ 20 } />
										<Text>{ item.text }</Text>
									</HStack>
								</CardBody>
								{ index < items.length - 1 && <CardDivider /> }
							</Fragment>
						) ) }
					</Card>
				</VStack>
			</VStack>
		</PageLayout>
	);
};

export default SiteCriticalError;
