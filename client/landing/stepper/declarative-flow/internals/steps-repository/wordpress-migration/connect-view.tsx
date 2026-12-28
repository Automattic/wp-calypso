import { localizeUrl } from '@automattic/i18n-utils';
import { Step } from '@automattic/onboarding';
import { Button } from '@wordpress/components';
import { useReducedMotion } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { createInterpolateElement } from '@wordpress/element';
import { sprintf } from '@wordpress/i18n';
import { useI18n } from '@wordpress/react-i18n';
import { Notice } from '@wordpress/ui';
import { useEffect, useState } from 'react';
import { formatSourceAddress } from '../site-migration-check/format-source-address';
import { ConnectSteps, type ConnectStep } from './connect-steps';
import { connectedPreviewMedia } from './connected-preview';
import { HELP_CENTER_STORE, HelpModal, type HandOff } from './help-modal';
import { MigrationLayout } from './layout';
import { MigrationKey } from './migration-key';
import { screenMedia } from './screen-preview';
import activateScreen from './screens/activate.webp';
import connectScreen from './screens/connect.webp';
import installScreen from './screens/install.webp';
import keyPastedScreen from './screens/key-pasted.webp';
import keyScreen from './screens/key.webp';
import { CURSOR_CARRY_DELAY, StepMedia } from './step-media';
import { StartError, type StartCopying } from './use-start-copying';
import type {
	WordPressMigrationFinding,
	WordPressMigrationSourceConnectionOption,
} from '@automattic/api-core';

const GUIDE_URL = 'https://wordpress.com/support/import/import-an-entire-wordpress-site/';

// For a source that can't install plugins from its own admin.
const PLUGIN_ZIP_URL = 'https://downloads.wordpress.org/plugin/wpcom-migration.latest-stable.zip';

/**
 * Connecting the source: with the plugin's own connect button, or with a key copied over by hand. A stopped run can come
 * back here with what stopped it, and one that couldn't connect comes back on the key.
 */
export function ConnectView( {
	sourceUrl,
	sourceAddress,
	connection,
	canInstallViaJetpack = false,
	failure,
	start,
	handOff,
	onBack,
}: {
	sourceUrl: string;
	sourceAddress: string;
	connection: WordPressMigrationSourceConnectionOption;
	canInstallViaJetpack?: boolean;
	failure?: WordPressMigrationFinding;
	start: StartCopying;
	handOff: HandOff;
	onBack?: () => void;
} ) {
	const { __ } = useI18n();
	const { setShowSupportDoc } = useDispatch( HELP_CENTER_STORE );
	const [ selected, setSelected ] = useState( 0 );
	// The plugin's own connecting is what didn't work, so a failed run comes back to the key.
	const [ hasChosenKey, setHasChosenKey ] = useState( false );
	const isUsingKey = hasChosenKey || failure?.suggested_action === 'connect_source';
	// One click installs the plugin and starts copying, so there are no steps to follow.
	const isUsingJetpack = canInstallViaJetpack && ! isUsingKey;
	const [ isHelpOpen, setIsHelpOpen ] = useState( false );
	// On first view it shows each step in turn, then settles back on the first; anything they choose ends it.
	const shouldReduceMotion = useReducedMotion();
	const [ tour, setTour ] = useState< 'playing' | 'done' | 'off' >(
		shouldReduceMotion ? 'off' : 'playing'
	);
	const selectStep = ( index: number ) => {
		setTour( 'off' );
		setSelected( index );
	};
	// New steps, so they get their own tour.
	const switchToKey = () => {
		setIsHelpOpen( false );
		setHasChosenKey( true );
		setTour( shouldReduceMotion ? 'off' : 'playing' );
		setSelected( 0 );
	};

	// Where the plugin's own links go, so the pictures show the same site.
	const siteAddress = connection.install_url
		? formatSourceAddress( connection.install_url.split( '/wp-admin/' )[ 0 ] )
		: sourceAddress;
	const adminAddress = `${ siteAddress }/wp-admin`;
	const installStep: ConnectStep = {
		title: __( 'Install and activate our plugin' ),
		description: sprintf(
			/* translators: %s: the address of the site being migrated, e.g. example.com. */
			__( 'On %s, your current site.' ),
			siteAddress
		),
		media: screenMedia( adminAddress, [
			{ src: installScreen, target: 'install' },
			// Activate takes Install's place, so the cursor stays put to click it.
			{ src: activateScreen, target: 'install' },
		] ),
	};
	const pluginSteps: ConnectStep[] = [
		installStep,
		{
			title: __( 'In the plugin, connect to WordPress.com' ),
			media: screenMedia( adminAddress, [ { src: connectScreen, target: 'connect' } ] ),
		},
		{
			title: __( 'Come back here to start copying' ),
			content: (
				<p className="wordpress-migration-step__step-note">
					{ createInterpolateElement(
						__(
							'If you aren’t able to start copying, try <button>connecting with a migration key</button> instead.'
						),
						{ button: <Button __next40pxDefaultSize variant="link" onClick={ switchToKey } /> }
					) }
				</p>
			),
			isContentHidden: true,
			media: connectedPreviewMedia,
		},
	];
	const keySteps: ConnectStep[] = [
		{
			...installStep,
			content: (
				<div className="wordpress-migration-step__step-actions">
					<Button
						__next40pxDefaultSize
						size="compact"
						variant="secondary"
						href={ connection.install_url }
						target="_blank"
					>
						{ __( 'Install the plugin ↗' ) }
					</Button>
					<Button __next40pxDefaultSize variant="link" href={ PLUGIN_ZIP_URL }>
						{ __( 'Download the plugin' ) }
					</Button>
				</div>
			),
		},
		{
			title: __( 'Copy your migration key' ),
			content: <MigrationKey value={ connection.key ?? '' } />,
			media: screenMedia( adminAddress, [ { src: keyScreen } ] ),
		},
		{
			title: __( 'Paste it on your current site' ),
			description: sprintf(
				/* translators: %s: the address of the site being migrated, e.g. example.com. */
				__( 'On %s, paste the key into the plugin and save.' ),
				siteAddress
			),
			content: (
				<Button
					__next40pxDefaultSize
					size="compact"
					variant="secondary"
					href={ connection.manual_url }
					target="_blank"
				>
					{ __( 'Open the migration key page ↗' ) }
				</Button>
			),
			media: screenMedia( adminAddress, [
				{ src: keyScreen, target: 'key' },
				{ src: keyPastedScreen, target: 'key-pasted' },
			] ),
		},
	];
	const steps = isUsingKey ? keySteps : pluginSteps;
	const media = steps[ selected ].media;
	// The tour only goes forward, so a cursor carries over whenever the step before had one too.
	const isCursorCarried = !! media?.cursor && !! steps[ selected - 1 ]?.media?.cursor;
	const tourDuration = media && media.duration + ( isCursorCarried ? CURSOR_CARRY_DELAY : 0 );

	useEffect( () => {
		if ( tour !== 'playing' || ! tourDuration ) {
			return;
		}
		const timeout = setTimeout( () => {
			if ( selected < steps.length - 1 ) {
				setSelected( selected + 1 );
				return;
			}
			setTour( 'done' );
			setSelected( 0 );
		}, tourDuration );
		return () => clearTimeout( timeout );
		// Switching to the key starts the clock again, even on the same step number.
	}, [ tour, isUsingKey, selected, steps.length, tourDuration ] );

	const installButton = isUsingJetpack ? (
		<Step.PrimaryButton
			isBusy={ start.isStarting }
			disabled={ start.isStarting }
			onClick={ start.installViaJetpack }
		>
			{ __( 'Install and start copying' ) }
		</Step.PrimaryButton>
	) : (
		<Step.PrimaryButton
			href={ connection.install_url }
			target="_blank"
			onClick={ () => selectStep( 0 ) }
		>
			{ __( 'Install the plugin ↗' ) }
		</Step.PrimaryButton>
	);

	return (
		<MigrationLayout
			title={ __( 'Connect your site' ) }
			onBack={ onBack }
			sourceUrl={ sourceUrl }
			sourceAddress={ sourceAddress }
			panel={
				! isUsingJetpack && media ? (
					<StepMedia
						// New steps, even on the same number, so it plays from the start.
						key={ isUsingKey ? 'key' : 'plugin' }
						media={ steps.map( ( { media } ) => media ) }
						selected={ selected }
						isStill={ tour === 'done' }
					/>
				) : undefined
			}
		>
			{ /* Nothing else to do here while the copy starts, which moves on from this view. */ }
			<div className="wordpress-migration-step__intro" inert={ start.isStarting }>
				<Step.Heading
					align="left"
					text={ __( 'Connect your site' ) }
					subText={
						isUsingJetpack
							? sprintf(
									/* translators: %s: the address of the site being migrated, e.g. example.com. */
									__(
										'We’ll use Jetpack to install our plugin on %s, then start copying. Your current site stays live while we copy it.'
									),
									siteAddress
								)
							: undefined
					}
				/>
				{ failure && <FailureNotice failure={ failure } /> }
				{ connection.installed_on_destination && ! connection.connected && ! isUsingKey && (
					<Notice.Root intent="warning">
						<Notice.Title>
							{ __( 'Install the plugin on the site you’re migrating from' ) }
						</Notice.Title>
						<Notice.Description>
							{ sprintf(
								/* translators: %s: the address of the site being migrated, e.g. example.com. */
								__(
									'The Migrate to WordPress.com plugin is active on your WordPress.com site, but it needs to be on %s.'
								),
								siteAddress
							) }
						</Notice.Description>
					</Notice.Root>
				) }
				{ ! isUsingJetpack && (
					<ConnectSteps steps={ steps } selected={ selected } onSelect={ selectStep } />
				) }
			</div>
			{ ( isUsingKey || isUsingJetpack ) && start.hasFailed && <StartError /> }
			<div className="wordpress-migration-step__actions">
				{ isUsingKey ? (
					<Step.PrimaryButton
						isBusy={ start.isStarting }
						disabled={ start.isStarting }
						onClick={ start.begin }
					>
						{ __( 'The key is added, start copying' ) }
					</Step.PrimaryButton>
				) : (
					installButton
				) }
				<Step.LinkButton
					disabled={ start.isStarting }
					onClick={ () => {
						if ( tour === 'playing' ) {
							setTour( 'off' );
						}
						setIsHelpOpen( true );
					} }
				>
					{ __( 'Having trouble connecting?' ) }
				</Step.LinkButton>
			</div>
			{ isHelpOpen && (
				<HelpModal
					title={ __( 'Help connecting your site' ) }
					onClose={ () => setIsHelpOpen( false ) }
					onUseKey={ isUsingKey ? undefined : switchToKey }
					onReadGuide={ () => {
						setIsHelpOpen( false );
						setShowSupportDoc( localizeUrl( GUIDE_URL ) );
					} }
					handOff={ handOff }
				/>
			) }
		</MigrationLayout>
	);
}

/**
 * What stopped the last run. The most common failure is laid out as its two ways forward, rather than the server's
 * one paragraph.
 */
export function FailureNotice( { failure }: { failure: WordPressMigrationFinding } ) {
	const { __ } = useI18n();
	const { code, label, message, data } = failure;
	return (
		<Notice.Root intent="error">
			<Notice.Title>{ label }</Notice.Title>
			{ code === 'source_plugin_unreachable' && typeof data?.address === 'string' ? (
				<>
					<Notice.Description>
						{ sprintf(
							/* translators: %s: the address of the site being migrated, e.g. example.com. */
							__(
								'Install and activate the latest version of the Migrate to WordPress.com plugin on %s.'
							),
							data.address
						) }
					</Notice.Description>
					<Notice.Description>
						{ __(
							'If the plugin is active and up to date, make sure the site isn’t behind a maintenance page, password protection, or a security plugin that blocks outside requests.'
						) }
					</Notice.Description>
				</>
			) : (
				<Notice.Description>{ message }</Notice.Description>
			) }
		</Notice.Root>
	);
}
