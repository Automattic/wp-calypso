import {
	sitePluginActivateMutation,
	sitePluginsQuery,
	sitePluginInstallMutation,
	siteWordPressMigrationConfigurationQuery,
	siteWordPressMigrationConfigureMutation,
	siteWordPressMigrationRunMutation,
} from '@automattic/api-queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Icon, published } from '@wordpress/icons';
import { Link, Stack } from '@wordpress/ui';
import { useEffect, useRef, useState } from 'react';
import { withSnackbar } from '../../../../app/snackbars/with-snackbar';
import ClipboardInputControl from '../../../../components/clipboard-input-control';
import ConfirmModal from '../../../../components/confirm-modal';
import Notice, { NoticeActionButton } from '../../../../components/notice';
import { Text } from '../../../../components/text';
import { getChangeSourceUrl } from './migration-card';
import { MigrationSplitLayout } from './split-layout';
import type {
	Site,
	WordPressMigrationFinding,
	WordPressMigrationSourceConnectionOption,
} from '@automattic/api-core';
import type { ReactElement, ReactNode } from 'react';

const MANUAL_INSTALL = 'manual-wpcom-install';
const MIGRATION_PLUGIN_SLUG = 'wpcom-migration';
const CONNECTION_POLL_INTERVAL = 2000;

export function Connect( {
	site,
	note,
	sourceAddress,
	failure,
	autoStart = false,
}: {
	site: Site;
	note: React.ReactNode;
	sourceAddress: string;
	failure?: WordPressMigrationFinding;
	// Starts the copy once the plugin we just installed reads as connected, for a migration that hasn't started yet.
	// A source connected by hand waits for the button.
	autoStart?: boolean;
} ) {
	const snackbar = { error: __( 'Failed to start the migration.' ) };
	const {
		data: configuration,
		isError,
		refetch,
	} = useQuery( siteWordPressMigrationConfigurationQuery( site.ID ) );
	const connectionOption = configuration?.available_source_connections.find(
		( { method } ) => method === MANUAL_INSTALL
	);
	const [ isShowingFallbacks, setIsShowingFallbacks ] = useState( false );
	const [ hasSeenKey, setHasSeenKey ] = useState( false );
	const [ isConfirming, setIsConfirming ] = useState( false );
	const fallbacksId = useInstanceId( Connect, 'wordpress-migration-fallbacks' );
	const configure = useMutation(
		withSnackbar( siteWordPressMigrationConfigureMutation( site.ID ), snackbar )
	);
	const run = useMutation( withSnackbar( siteWordPressMigrationRunMutation( site.ID ), snackbar ) );
	const isStarting = configure.isPending || run.isPending;
	const installPlugin = useMutation( sitePluginInstallMutation() );
	const activatePlugin = useMutation( sitePluginActivateMutation() );
	const jetpackBlogId = connectionOption?.can_install_via_jetpack
		? connectionOption.jetpack_install_blog_id
		: null;
	const queryClient = useQueryClient();
	const [ isLookingForPlugin, setIsLookingForPlugin ] = useState( false );
	const [ lookupFailed, setLookupFailed ] = useState( false );
	// Active, it only needs connecting. Inactive, Jetpack can activate it instead of installing it.
	const isActiveOnSource = connectionOption?.source_plugin_status === 'active';
	const isInstalledOnSource = connectionOption?.source_plugin_status === 'inactive';
	const isInstalling = installPlugin.isPending || activatePlugin.isPending || isLookingForPlugin;
	const [ wasAlreadyActive, setWasAlreadyActive ] = useState( false );
	const hasInstalled = activatePlugin.isSuccess || wasAlreadyActive;
	const installError = installPlugin.error ?? activatePlugin.error;
	const isConnected = !! connectionOption?.connected;
	// A source that refused our key has the plugin, and its step has no install button to point to.
	const isOnDestinationOnly =
		!! connectionOption?.installed_on_destination &&
		! isConnected &&
		failure?.code !== 'source_connection_failed';
	const changeSourceUrl = getChangeSourceUrl( site, configuration?.source_url );

	const startMigration = () =>
		configure.mutate(
			{ source_connection: { method: MANUAL_INSTALL } },
			{ onSuccess: () => run.mutate( {} ) }
		);

	const activateInstalled = ( blogId: number, pluginId: string ) =>
		activatePlugin.mutate( { siteId: blogId, pluginId }, { onSuccess: () => refetch() } );

	// Reads the source's plugin list for the migration plugin and activates it, unless it's already active.
	const activateExisting = async ( blogId: number ) => {
		setIsLookingForPlugin( true );
		setLookupFailed( false );
		try {
			const { plugins } = await queryClient.fetchQuery( {
				...sitePluginsQuery( blogId ),
				staleTime: 0,
			} );
			const existing = plugins.find( ( { slug } ) => slug === MIGRATION_PLUGIN_SLUG );
			if ( ! existing ) {
				setLookupFailed( true );
				return;
			}
			installPlugin.reset();
			if ( existing.active ) {
				setWasAlreadyActive( true );
				refetch();
			} else {
				activateInstalled( blogId, existing.id ?? existing.name );
			}
		} catch {
			setLookupFailed( true );
		} finally {
			setIsLookingForPlugin( false );
		}
	};

	const installViaJetpack = ( blogId: number ) => {
		// The source already has it, so there's nothing to install.
		if ( isInstalledOnSource ) {
			return activateExisting( blogId );
		}
		installPlugin.mutate(
			{ siteId: blogId, pluginId: MIGRATION_PLUGIN_SLUG },
			{
				// The install replies with the plugin's file in `name`, and without an `id`.
				onSuccess: ( { id, name } ) => activateInstalled( blogId, id ?? name ),
				// It may have been put there since the configuration was read: use it.
				onError: () => activateExisting( blogId ),
			}
		);
	};

	// The plugin connects itself shortly after it's activated, so look for that rather than waiting for a refocus.
	const isAwaitingConnection = ( hasInstalled || isActiveOnSource ) && ! isConnected;
	useEffect( () => {
		if ( ! isAwaitingConnection ) {
			return;
		}
		const interval = setInterval( () => refetch(), CONNECTION_POLL_INTERVAL );
		return () => clearInterval( interval );
	}, [ isAwaitingConnection, refetch ] );

	const hasAutoStarted = useRef( false );
	useEffect( () => {
		if ( ! autoStart || ! hasInstalled || ! isConnected || failure || hasAutoStarted.current ) {
			return;
		}
		hasAutoStarted.current = true;
		startMigration();
	} );

	const onStart = () => {
		// A key copied in by hand doesn't read as connected, so check rather than assume the source can't be reached.
		if ( ! isConnected && ! hasSeenKey ) {
			setIsConfirming( true );
			return;
		}

		startMigration();
	};

	const toggleFallbacks = () => {
		setIsShowingFallbacks( ! isShowingFallbacks );
		setHasSeenKey( true );
	};

	const { title, description, actions, steps, fallbacks, isKeyInline, connected } = getConnectStep(
		{
			failure,
			isConnected,
			sourceAddress,
			changeSourceUrl,
			connectionOption,
			isStarting,
			isInstalling,
			isInstalledOnSource,
			isActiveOnSource,
			onInstall: jetpackBlogId ? () => installViaJetpack( jetpackBlogId ) : undefined,
			onRun: () => run.mutate( {} ),
			onStart,
		}
	);

	const keyField = connectionOption && (
		<ClipboardInputControl
			label={ __( 'Migration key' ) }
			value={ connectionOption.key ?? '' }
			readOnly
		/>
	);

	return (
		<MigrationSplitLayout
			title={ title }
			description={ description }
			sourceAddress={ sourceAddress }
			back={ {
				label: __( 'Back' ),
				href: changeSourceUrl,
				disabled: isStarting,
			} }
		>
			{ /* What stopped the last run stays until the next one, even once the source reads as connected: it may still refuse. */ }
			{ failure && (
				<Notice
					variant="error"
					title={ sprintf(
						/* translators: %s: what stopped the migration, e.g. "We couldn’t connect to the migration plugin". */
						__( 'The last attempt ran into a problem: %s' ),
						failure.label
					) }
				>
					<div className="wordpress-migration__message">{ getFailureMessage( failure ) }</div>
				</Notice>
			) }
			{ /* Only when there's nothing to show: a failed refresh leaves what was last read on screen. */ }
			{ isError && ! connectionOption && (
				<Notice
					variant="error"
					actions={
						<NoticeActionButton variant="minimal" onClick={ () => refetch() }>
							{ __( 'Try again' ) }
						</NoticeActionButton>
					}
				>
					{ __( 'We couldn’t load your site’s details.' ) }
				</Notice>
			) }
			{ isOnDestinationOnly && (
				<Notice
					variant="warning"
					title={ __( 'Install the plugin on the site you’re migrating from' ) }
				>
					{ withDomain(
						/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
						__(
							'The Migrate to WordPress.com plugin is active on your WordPress.com site, but it needs to be on <domain />. Click the button below to install it.'
						),
						sourceAddress
					) }
				</Notice>
			) }
			{ ( installPlugin.isError || activatePlugin.isError || lookupFailed ) &&
				! isLookingForPlugin && (
					<Notice variant="error" title={ __( 'We couldn’t install the plugin' ) }>
						<Stack direction="column" gap="xs">
							{ installError && <span>{ installError.message }</span> }
							<span>
								{ __(
									'Select the button to try again, or use the help below to set up the plugin yourself.'
								) }
							</span>
						</Stack>
					</Notice>
				) }
			{ isAwaitingConnection && (
				<Notice
					variant="info"
					title={ hasInstalled ? __( 'Plugin installed' ) : __( 'The plugin is active' ) }
				>
					{ createInterpolateElement(
						__(
							'We’re connecting it to WordPress.com. If this takes more than a moment, <link>connect it on your site</link>.'
						),
						{ link: linkTo( connectionOption?.connect_url ) }
					) }
				</Notice>
			) }
			{ /* Hidden, not removed: swapping it out under Google Translate can crash the page (react/react#11538). */ }
			<Stack
				direction="column"
				gap="lg"
				hidden={ connected === 'notice' }
				className="wordpress-migration__connect-help"
			>
				{ connected === 'hint' && (
					<Stack
						gap="xs"
						align="flex-start"
						justify="flex-start"
						className="wordpress-migration__connected-hint"
					>
						<Icon icon={ published } size={ 18 } />
						<Text>
							{ __(
								'Your site appears to have the plugin installed and connected to WordPress.com.'
							) }
						</Text>
					</Stack>
				) }
				<ol hidden={ !! connected } className="wordpress-migration__steps">
					{ steps.map( ( step, index ) => (
						<li key={ index }>
							<Text>{ step }</Text>
						</li>
					) ) }
				</ol>
				{ isKeyInline && keyField }
			</Stack>
			{ actions && (
				<Stack direction="column" gap="md" className="wordpress-migration__actions">
					{ actions }
				</Stack>
			) }
			{ /* Hidden, not removed, for the same reason as above. */ }
			<Stack
				direction="column"
				gap="lg"
				hidden={ connected === 'notice' }
				className="wordpress-migration__connect-help"
			>
				<Stack direction="column" gap="lg">
					<Button
						__next40pxDefaultSize
						variant="link"
						aria-expanded={ isShowingFallbacks }
						aria-controls={ isShowingFallbacks ? fallbacksId : undefined }
						// Its links and key come with the site's details, so it opens once they've loaded.
						disabled={ ! connectionOption }
						onClick={ toggleFallbacks }
						className="wordpress-migration__fallbacks-toggle"
					>
						{ __( 'Having trouble connecting?' ) }
					</Button>
					{ isShowingFallbacks && connectionOption && (
						<Stack direction="column" gap="lg" id={ fallbacksId }>
							<Stack
								direction="column"
								gap="xs"
								render={ <ul /> }
								className="wordpress-migration__list"
							>
								{ fallbacks.map( ( fallback, index ) => (
									<Text as="li" variant="muted" key={ index }>
										{ fallback }
									</Text>
								) ) }
							</Stack>
							{ ! isKeyInline && keyField }
						</Stack>
					) }
				</Stack>
			</Stack>
			<ConfirmModal
				__experimentalHideHeader={ false }
				title={ __( 'Have you connected your site?' ) }
				isDismissible={ false }
				isOpen={ isConfirming }
				cancelButtonText={ __( 'Go back' ) }
				confirmButtonProps={ { label: __( 'Start the migration' ) } }
				onCancel={ () => setIsConfirming( false ) }
				onConfirm={ () => {
					setIsConfirming( false );
					startMigration();
				} }
			>
				{ withDomain(
					/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
					__(
						'We haven’t been able to confirm that <domain /> is connected to WordPress.com. Only continue if you have connected the plugin or copied over the migration key manually.'
					),
					sourceAddress
				) }
			</ConfirmModal>

			{ note }
		</MigrationSplitLayout>
	);
}

/**
 * Everything the connect step shows that depends on the current state/attempt.
 */
function getConnectStep( {
	failure,
	isConnected,
	sourceAddress,
	changeSourceUrl,
	connectionOption,
	isStarting,
	isInstalling,
	isInstalledOnSource,
	isActiveOnSource,
	onInstall,
	onRun,
	onStart,
}: {
	failure?: WordPressMigrationFinding;
	isConnected: boolean;
	sourceAddress: string;
	changeSourceUrl: string;
	connectionOption?: WordPressMigrationSourceConnectionOption;
	isStarting: boolean;
	isInstalling: boolean;
	// The source has the plugin but it isn't active, so the button activates it.
	isInstalledOnSource: boolean;
	// The plugin is active on the source but not connected, so there's nothing to install.
	isActiveOnSource: boolean;
	// Set when the source's Jetpack connection can install our plugin there, which a click does instead of a link.
	onInstall?: () => void;
	onRun: () => void;
	onStart: () => void;
} ): {
	title: string;
	description?: ReactNode;
	actions: ReactNode;
	steps: ReactNode[];
	fallbacks: ReactNode[];
	// Whether the key shows with the steps, rather than with the other ways to set this up.
	isKeyInline: boolean;
	// Once the source reads as connected: a notice that says so, or only a hint after a failed run.
	connected?: 'notice' | 'hint';
} {
	const linkButton = ( href: string | undefined, label: string ) => (
		<Button
			__next40pxDefaultSize
			variant="primary"
			href={ href }
			target="_blank"
			disabled={ ! connectionOption }
		>
			{ label }
		</Button>
	);
	// Beside the step's own action, starting comes second, and says what has to be done first.
	const startButton = ( onClick: () => void, label?: string ) => (
		<Button
			__next40pxDefaultSize
			variant={ label ? 'secondary' : 'primary' }
			isBusy={ isStarting }
			disabled={ ! connectionOption || isStarting }
			onClick={ onClick }
		>
			{ label ?? __( 'Start copying' ) }
		</Button>
	);

	// The plugin answered but refused our key, so go straight to adding it by hand. That works whichever account the
	// plugin is connected to, and whatever kept the key from getting there through Jetpack. Even a source that reads as
	// connected may be connected to another account.
	if ( failure?.code === 'source_connection_failed' ) {
		return {
			title: __( 'Connect your site' ),
			// Only a run: configuring again would forget what was accepted, like an unverified certificate.
			actions: (
				<>
					{ linkButton( connectionOption?.manual_url, __( 'Open the migration key page ↗' ) ) }
					{ startButton( onRun, __( 'The key is added, start copying' ) ) }
				</>
			),
			isKeyInline: true,
			steps: [
				withDomain(
					/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
					__( 'On <domain />, copy the migration key into the plugin’s settings page.' ),
					sourceAddress
				),
				__( 'Come back here to start copying.' ),
			],
			fallbacks: [
				// The key page link goes to the usual wp-admin address, which some sites move or hide.
				withDomain(
					/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
					__(
						'Log in to the WordPress admin dashboard on <domain />, select “Migrate to WordPress.com” in the menu, then select Add Migration Key.'
					),
					sourceAddress
				),
				createInterpolateElement(
					__(
						'Don’t see “Migrate to WordPress.com” in the menu? Install the plugin from <link>WordPress.org</link>.'
					),
					{ link: linkTo( connectionOption?.plugin_url ) }
				),
			],
		};
	}

	let firstStep: ReactNode;
	if ( onInstall && isInstalledOnSource ) {
		firstStep = withDomain(
			/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
			__(
				'Select Activate the plugin. We’ll activate the Migrate to WordPress.com plugin on <domain /> for you.'
			),
			sourceAddress
		);
	} else if ( onInstall ) {
		firstStep = withDomain(
			/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
			__(
				'Select Install the plugin. We’ll install and activate the Migrate to WordPress.com plugin on <domain /> for you.'
			),
			sourceAddress
		);
	} else {
		firstStep = (
			<>
				{ __( 'Install and activate our plugin' ) }
				<span className="wordpress-migration__step-detail">
					{ withDomain(
						/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
						__( 'On <domain />, your current site.' ),
						sourceAddress
					) }
				</span>
			</>
		);
	}

	const install = {
		title: __( 'Connect your site' ),
		actions: (
			<>
				{ onInstall ? (
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isInstalling }
						disabled={ isInstalling }
						onClick={ onInstall }
					>
						{ isInstalledOnSource ? __( 'Activate the plugin' ) : __( 'Install the plugin' ) }
					</Button>
				) : (
					linkButton( connectionOption?.install_url, __( 'Install the plugin ↗' ) )
				) }
				{ ! onInstall && startButton( onStart, __( 'The plugin is connected, start copying' ) ) }
			</>
		),
		isKeyInline: false,
		steps: [
			firstStep,
			...( onInstall
				? [ __( 'We’ll connect it to WordPress.com and start the migration for you.' ) ]
				: [
						__( 'In the plugin, connect it to WordPress.com.' ),
						__( 'Come back here to start copying.' ),
					] ),
		],
		fallbacks: [
			createInterpolateElement(
				__( 'Unable to find the plugin? Download it from <link>WordPress.org</link>' ),
				{ link: linkTo( connectionOption?.plugin_url ) }
			),
			createInterpolateElement(
				__( 'Already have the plugin? Connect on its <link>settings page</link>' ),
				{ link: linkTo( connectionOption?.connect_url ) }
			),
			createInterpolateElement(
				__(
					'Can’t connect? Copy the migration key onto the plugin’s <link>migration key page</link>'
				),
				{ link: linkTo( connectionOption?.manual_url ) }
			),
			withDomain(
				/* translators: <domain /> is the address of the site being migrated, e.g. example.com/shop/. */
				__( 'Is <domain /> not the site you’re migrating from? <link>Change the address</link>' ),
				sourceAddress,
				{ link: <Link href={ changeSourceUrl } /> }
			),
		],
	};

	// Connected, the steps are hidden but the ways to set this up stay a click away. After a failed run that's a hint,
	// not a success: the source may still refuse.
	if ( isConnected ) {
		return {
			...install,
			// After a failed run the source may still refuse, so it isn't announced as ready.
			title: failure ? __( 'Connect your site' ) : __( 'Plugin connected' ),
			description: failure
				? undefined
				: withDomain(
						/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
						__(
							'We’re ready to copy <domain />. Your current site stays live and unchanged while we copy it.'
						),
						sourceAddress
					),
			actions: startButton( onStart ),
			connected: failure ? 'hint' : 'notice',
		};
	}

	// Already active on the source, it connects itself shortly: the link to its settings page is for when it doesn't.
	if ( isActiveOnSource ) {
		return {
			...install,
			title: __( 'Connect your site' ),
			actions: (
				<>
					{ linkButton( connectionOption?.connect_url, __( 'Connect the plugin ↗' ) ) }
					{ startButton( onStart, __( 'The plugin is connected, start copying' ) ) }
				</>
			),
			steps: [
				withDomain(
					/* translators: <domain /> is the domain of the site being migrated, e.g. example.com. */
					__( 'On <domain />, open the plugin’s settings page and connect to WordPress.com.' ),
					sourceAddress
				),
				__( 'Come back here to start copying.' ),
			],
		};
	}

	return install;
}

// The most common failure, laid out as its two ways forward rather than the server's one paragraph.
function getFailureMessage( { code, message, data }: WordPressMigrationFinding ) {
	if ( code !== 'source_plugin_unreachable' || typeof data?.address !== 'string' ) {
		return message;
	}

	return (
		<Stack direction="column" gap="sm">
			<span>
				{ withDomain(
					/* translators: <domain /> is the address of the site being migrated, e.g. example.com. */
					__(
						'Install and activate the latest version of the Migrate to WordPress.com plugin on <domain />.'
					),
					data.address
				) }
			</span>
			<span>
				{ __(
					'If the plugin is active and up to date, make sure the site isn’t behind a maintenance page, password protection, or a security plugin that blocks outside requests.'
				) }
			</span>
		</Stack>
	);
}

function withDomain(
	text: string,
	sourceAddress: string,
	elements?: Record< string, ReactElement >
) {
	return createInterpolateElement( text, {
		domain: <code className="wordpress-migration__domain">{ sourceAddress }</code>,
		...elements,
	} );
}

function linkTo( url?: string ) {
	return <Link openInNewTab href={ url ?? '' } />;
}
