import {
	siteWordPressMigrationConfigurationQuery,
	siteWordPressMigrationStatusQuery,
} from '@automattic/api-queries';
import { Step } from '@automattic/onboarding';
import { useQuery as useApiQuery, useQueryClient } from '@tanstack/react-query';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';
import { useEffect, useRef, useState } from 'react';
import DocumentHead from 'calypso/components/data/document-head';
import { useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteData } from 'calypso/landing/stepper/hooks/use-site-data';
import { useSelector } from 'calypso/state';
import { getCurrentUserId } from 'calypso/state/current-user/selectors';
import { formatSourceAddress } from '../site-migration-check/format-source-address';
import { ConnectView, FailureNotice } from './connect-view';
import { FindingsView } from './findings-view';
import { ContactUs, useHandOff } from './help-modal';
import { MigrationLayout } from './layout';
import { MigrationProgress } from './migration-progress';
import { getStoppedBy, OurTeamView } from './our-team-view';
import { JETPACK_INSTALL, MANUAL_INSTALL, StartError, useStartCopying } from './use-start-copying';
import type { Step as StepType } from '../../types';
import type {
	WordPressMigrationConfiguration,
	WordPressMigrationStatus,
} from '@automattic/api-core';

import './style.scss';

type View =
	| 'loading'
	| 'unreadable'
	| 'our-team'
	| 'connect'
	| 'ready'
	| 'findings'
	| 'copying'
	| 'copied'
	| 'cancelled'
	| 'with-our-team';

type Submit = {
	action:
		| 'migration-page'
		| 'dashboard'
		| 'cancelled'
		| 'share-access'
		| 'change-source'
		| 'upgrade-plan'
		| 'restart';
	// The address being migrated, for starting over from it, once the migration has been read.
	from?: string;
};

// How long the migration can go unread before saying so. Near the end, the site's users are set up again on its new
// server, so the person migrating it can lose access for a while.
const OUT_OF_TOUCH_AFTER = 2 * 60 * 1000;

// Refused requests aren't asked again straight away, as they won't come right by then. Polling asks again later.
const isRefused = ( error: unknown ) => {
	const code = ( error as { statusCode?: number } | null )?.statusCode;
	return !! code && code >= 400 && code < 500;
};

const isStopped = ( status?: WordPressMigrationStatus ) =>
	status?.status === 'paused' || status?.status === 'failed';

// A failed run that connecting the source again would fix, which includes the plugin failing to install on it. The
// migration page reads it the same way.
const getConnectFailure = ( status?: WordPressMigrationStatus ) =>
	status?.status === 'failed'
		? status.findings.find(
				( { suggested_action, code } ) =>
					suggested_action === 'connect_source' || code === 'source_plugin_install_failed'
			)
		: undefined;

// The server stops offering this once an install has failed, but the configuration is only read again every so often,
// so a failed install in the status ends it right away.
const canInstallViaJetpack = (
	configuration?: WordPressMigrationConfiguration,
	status?: WordPressMigrationStatus
) =>
	! status?.findings.some( ( { code } ) => code === 'source_plugin_install_failed' ) &&
	!! configuration?.available_source_connections.some(
		( { method } ) => method === JETPACK_INSTALL
	);

const getConnection = ( configuration?: WordPressMigrationConfiguration ) =>
	configuration?.available_source_connections.find( ( { method } ) => method === MANUAL_INSTALL );

/**
 * Which view the migration is in, read fresh from the server each time. Only a migration our team has taken on is
 * followed on the site's migration page. Anything this step can't make sense of reads as not loaded, which it keeps
 * checking, rather than sending them somewhere else.
 */
function getView(
	status: WordPressMigrationStatus | undefined,
	configuration: WordPressMigrationConfiguration | undefined,
	isError: boolean,
	isBackToConnect: boolean
): View {
	if ( isError ) {
		return 'unreadable';
	}
	if ( ! status ) {
		return 'loading';
	}
	// A run that failed can be handed to our team by the server, which offers it here first. Otherwise our team has it.
	if ( status.handed_off ) {
		return status.status === 'failed' && getStoppedBy( status ) ? 'our-team' : 'with-our-team';
	}
	const connectFailure = getConnectFailure( status );
	switch ( status.status ) {
		case 'running':
			return 'copying';
		case 'completed':
			return 'copied';
		// Cancelled on the migration page, maybe since this tab last looked.
		case 'cancelled':
			return 'cancelled';
		case 'paused':
		case 'failed':
			if ( ! connectFailure && ! isBackToConnect ) {
				return 'findings';
			}
			// Connecting is what failed, or they chose to go back to it: on to connecting, as before a first run.
			break;
		case 'not_started':
			break;
		// One the server added since; it may move on to one this knows.
		default:
			return 'unreadable';
	}
	if ( ! configuration ) {
		return 'loading';
	}
	const connection = getConnection( configuration );
	if ( ! connection ) {
		return 'unreadable';
	}
	// A connection that failed isn't ready, however connected the plugin says it is.
	return connection.connected && ! connectFailure ? 'ready' : 'connect';
}

/**
 * Takes a WordPress source from a configured migration to a finished one, showing whichever view the migration is
 * in. Once prepare has configured it, everything comes from the migration's status and configuration.
 */
const WordPressMigration: StepType< { submits: Submit } > = function WordPressMigration( {
	navigation,
} ) {
	const { __ } = useI18n();
	const queryClient = useQueryClient();
	const { siteId, siteSlug } = useSiteData();
	const site = useSiteQuery();
	const userId = useSelector( getCurrentUserId );

	const status = useApiQuery( {
		...siteWordPressMigrationStatusQuery( siteId ),
		enabled: !! siteId,
		retry: ( count, error ) => ! isRefused( error ) && count < 3,
		// Before it starts, the migration can still move on elsewhere, like on the migration page or by our team. Unread,
		// it keeps being asked for: whatever's in the way may clear.
		refetchInterval: ( { state } ) => {
			const current = state.data?.status;
			if ( current === 'running' ) {
				return 5000;
			}
			return current === 'completed' || current === 'cancelled' ? false : 15000;
		},
		refetchOnWindowFocus: 'always',
	} );
	// Something else, like prepare configuring it again, may have changed it since this was last read, so only what's
	// read now counts.
	const migration = status.isFetchedAfterMount ? status.data : undefined;
	const connectFailure = getConnectFailure( migration );
	// A stopped run can go back to connecting the source, until it's no longer stopped.
	const [ isBackToConnect, setIsBackToConnect ] = useState( false );
	if ( isBackToConnect && migration && ! isStopped( migration ) ) {
		setIsBackToConnect( false );
	}
	const isConnecting =
		! migration || migration.status === 'not_started' || !! connectFailure || isBackToConnect;
	// What stopped the run stays on screen there, so connecting again doesn't read as nothing having gone wrong.
	const failure = connectFailure ?? ( isBackToConnect ? getStoppedBy( migration ) : undefined );
	const configuration = useApiQuery( {
		...siteWordPressMigrationConfigurationQuery( siteId ),
		enabled: !! siteId && isConnecting,
		// The source is connected on its own site, usually in another tab, so check on coming back and every so often.
		refetchOnWindowFocus: 'always',
		refetchInterval: 15000,
		retry: ( count, error ) => ! isRefused( error ) && count < 3,
	} );
	const configurationData = configuration.isFetchedAfterMount ? configuration.data : undefined;
	const connection = getConnection( configurationData );
	// Whatever was last read stays on screen through a failed refresh, as on the migration page.
	const isUnread = status.isLoadingError || ( isConnecting && configuration.isLoadingError );
	const view = getView( migration, configurationData, isUnread, isBackToConnect );
	// Only adding the key keeps the run as it was; anything else connects again from the start, as on the migration page.
	const start = useStartCopying( {
		siteId,
		isRetry: connectFailure?.code === 'source_connection_failed',
	} );
	// Only the site's administrators can read its migration. Its owner can still lose that while it moves servers.
	const isAdmin =
		!! site.data &&
		( site.data.capabilities?.manage_options === true || site.data.site_owner === userId );
	// Unread from the start, and not theirs to read, it's somewhere they shouldn't be: they start their own. A site that
	// failed to load only counts when the migration was refused too, not when either is just unreachable for now.
	// Without a site to read, from a link that names none or a site that can't be found, there's no migration to follow.
	const isSiteless = ! siteId && ( ! siteSlug || site.isError );
	const isElsewhere =
		isSiteless ||
		( isUnread && ! isAdmin && ( !! site.data || ( site.isError && isRefused( status.error ) ) ) );
	const isOutOfTouch =
		status.isRefetchError && status.errorUpdatedAt - status.dataUpdatedAt > OUT_OF_TOUCH_AFTER;

	const sourceUrl = migration?.source_url ?? '';
	const sourceAddress = formatSourceAddress( sourceUrl );
	const layout = { sourceUrl, sourceAddress };

	const submit = ( action: Submit[ 'action' ] ) =>
		navigation.submit?.( { action, from: sourceUrl || undefined } );
	// Leaving loads a new page, and a poll can answer before it does, so only the first place we leave for counts.
	const hasLeft = useRef( false );
	const leave = ( action: Submit[ 'action' ] ) => {
		if ( ! hasLeft.current ) {
			hasLeft.current = true;
			submit( action );
		}
	};
	const handOff = useHandOff( { siteId, onHandedOff: () => leave( 'share-access' ) } );
	useEffect( () => {
		// Handing off is read as with our team before it answers, so it goes on to sharing access instead.
		if ( view === 'with-our-team' && ! handOff.isPending ) {
			leave( 'migration-page' );
		}
		if ( view === 'cancelled' ) {
			leave( 'cancelled' );
		}
		if ( isElsewhere ) {
			leave( 'restart' );
		}
	} );

	// The site is marked done before the migration reports completing, so the dashboard is ready for it right away.
	const [ isRedirectOverdue, setIsRedirectOverdue ] = useState( false );
	useEffect( () => {
		if ( view !== 'copied' ) {
			return;
		}

		// Show the copy as done for a moment before leaving, and offer a way out if leaving doesn't happen.
		const pause = 3000;
		const gracePeriod = 5000;
		const redirect = setTimeout( () => leave( 'dashboard' ), pause );
		const overdue = setTimeout( () => setIsRedirectOverdue( true ), pause + gracePeriod );
		return () => {
			clearTimeout( redirect );
			clearTimeout( overdue );
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps -- Timed from the moment the copy shows as done.
	}, [ view ] );

	if ( view === 'loading' || view === 'with-our-team' || view === 'cancelled' || isElsewhere ) {
		return (
			<>
				<DocumentHead title={ __( 'Connect your site' ) } />
				<Step.Loading />
			</>
		);
	}

	// Going back to connecting from a stopped run can be undone, as long as nothing has started since.
	const backToFindings =
		isBackToConnect && ! start.isStarting ? () => setIsBackToConnect( false ) : undefined;

	if ( view === 'unreadable' ) {
		return (
			<MigrationLayout { ...layout } title={ __( 'Connect your site' ) } onBack={ backToFindings }>
				<Step.Heading
					align="left"
					text={ __( 'We couldn’t load your migration' ) }
					subText={ __( 'We’ll keep trying. If it doesn’t load in a few minutes, contact us.' ) }
				/>
				<div className="wordpress-migration-step__actions">
					<Step.PrimaryButton
						isBusy={ status.isFetching || configuration.isFetching }
						disabled={ status.isFetching || configuration.isFetching }
						onClick={ () => {
							status.refetch();
							if ( isConnecting ) {
								configuration.refetch();
							}
						} }
					>
						{ __( 'Try again' ) }
					</Step.PrimaryButton>
					<ContactUs handOff={ handOff } />
				</div>
			</MigrationLayout>
		);
	}

	if ( view === 'our-team' && migration ) {
		return (
			<OurTeamView
				{ ...layout }
				siteId={ siteId }
				migration={ migration }
				onShareAccess={ () => leave( 'share-access' ) }
			/>
		);
	}

	if ( view === 'connect' && connection ) {
		return (
			<ConnectView
				{ ...layout }
				connection={ connection }
				canInstallViaJetpack={ canInstallViaJetpack( configurationData, migration ) }
				failure={ failure }
				start={ start }
				handOff={ handOff }
				onBack={ backToFindings }
			/>
		);
	}

	if ( view === 'ready' ) {
		return (
			<MigrationLayout { ...layout } title={ __( 'Connect your site' ) } onBack={ backToFindings }>
				<Step.Heading
					align="left"
					text={ __( 'Plugin connected' ) }
					subText={ sprintf(
						/* translators: %s: the address of the site being migrated, e.g. example.com. */
						__(
							'We’re ready to copy %s. Your current site stays live and unchanged while we copy it.'
						),
						sourceAddress
					) }
				/>
				{ failure && <FailureNotice failure={ failure } /> }
				{ start.hasFailed && <StartError /> }
				<div className="wordpress-migration-step__actions">
					<Step.PrimaryButton
						isBusy={ start.isStarting }
						disabled={ start.isStarting }
						onClick={ start.begin }
					>
						{ __( 'Start copying' ) }
					</Step.PrimaryButton>
					{ start.hasFailed && <ContactUs handOff={ handOff } disabled={ start.isStarting } /> }
				</div>
			</MigrationLayout>
		);
	}

	if ( view === 'findings' && migration ) {
		return (
			<FindingsView
				{ ...layout }
				migration={ migration }
				start={ start }
				handOff={ handOff }
				onChangeSource={ () => leave( 'change-source' ) }
				onUpgradePlan={ () => leave( 'upgrade-plan' ) }
				onBackToConnect={ () => {
					// It isn't kept up while the run is stopped, and the source may have changed since.
					queryClient.invalidateQueries( {
						queryKey: siteWordPressMigrationConfigurationQuery( siteId ).queryKey,
					} );
					setIsBackToConnect( true );
				} }
			/>
		);
	}

	if ( view === 'copied' ) {
		return (
			<MigrationLayout { ...layout } title={ __( 'Copying your site' ) }>
				<Step.Heading
					align="left"
					text={ __( 'Your site is copied' ) }
					subText={ sprintf(
						/* translators: %s: the address of the site being migrated, e.g. example.com. */
						__(
							'We’ve copied %s to WordPress.com. Your current site is still live and unchanged.'
						),
						sourceAddress
					) }
				/>
				<MigrationProgress isFinished />
				{ isRedirectOverdue && (
					<div className="wordpress-migration-step__actions">
						{ /* Not left yet, so it goes straight there rather than through leave(). */ }
						<Step.PrimaryButton onClick={ () => submit( 'dashboard' ) }>
							{ __( 'Go to your dashboard' ) }
						</Step.PrimaryButton>
					</div>
				) }
			</MigrationLayout>
		);
	}

	const [ email ] = migration?.notification_emails ?? [];
	const isPastVerifying = migration?.phase === 'migration' || migration?.phase === 'cleanup';

	return (
		<MigrationLayout { ...layout } title={ __( 'Copying your site' ) }>
			<Step.Heading
				align="left"
				text={ __( 'Copying your site' ) }
				subText={ sprintf(
					/* translators: %s: the address of the site being migrated, e.g. example.com. */
					__( 'We’re copying %s to WordPress.com. Your current site stays live and unchanged.' ),
					sourceAddress
				) }
			/>
			<MigrationProgress phase={ migration?.phase } message={ migration?.progress?.message } />
			{ isOutOfTouch && (
				<Notice.Root intent="warning">
					<Notice.Description>
						{ __(
							'We can’t check on your migration right now, so this may be out of date. We’ll keep trying.'
						) }
					</Notice.Description>
				</Notice.Root>
			) }
			{ /* Verifying can still stop for something to fix here, so only once it's past that. */ }
			{ isPastVerifying && (
				<div className="wordpress-migration-step__note">
					<strong>{ __( 'You can close this screen' ) }</strong>
					{ /* Keyed, so losing the email swaps the whole element; avoids a Google Translate DOM crash (react/react#11538). */ }
					<p key={ email ? 'email' : 'background' }>
						{ email
							? sprintf(
									/* translators: %s: the address we email when the copy is done, e.g. a@example.com. */
									__( 'We’ll email you at %s when it’s done.' ),
									email
								)
							: __( 'The migration will continue running in the background.' ) }
					</p>
				</div>
			) }
		</MigrationLayout>
	);
};

export default WordPressMigration;
