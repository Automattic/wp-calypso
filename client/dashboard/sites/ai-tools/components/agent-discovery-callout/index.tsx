import { __experimentalText as Text, Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { pause, play } from '@wordpress/icons';
import { cloneElement, useEffect, useRef, useState } from 'react';
import { sparkle } from '../../../../app/omnibar/admin-bar-icon';
import { Callout } from '../../../../components/callout';
import UpsellCTAButton from '../../../../components/upsell-cta-button';
import posterUrl from '../../images/agent-teaser-poster.webp';
import { AGENT_DISCOVERY_TREATMENT, getAgentDiscoveryUpgradeUrl } from '../../utils';
import type { Site } from '@automattic/api-core';

import './style.scss';

const VIDEO_URL =
	'https://wordpress.com/wp-content/uploads/2026/10/ai-web-builder_final-compressed.mp4-1.mp4';

/**
 * The demo video, playing muted on a loop, with a button over it to pause and play it.
 */
function DemoVideoPlayer() {
	const videoRef = useRef< HTMLVideoElement >( null );
	const [ isPlaying, setIsPlaying ] = useState( false );
	const [ hasFailed, setHasFailed ] = useState( false );

	// Not `autoplay`: Chrome pauses a muted `autoplay` video it judges out of view. A video
	// that doesn't start leaves the button offering to play it.
	useEffect( () => {
		videoRef.current?.play()?.catch( () => {} );
	}, [] );

	return (
		<div className="agent-discovery-callout__player">
			<video
				ref={ videoRef }
				src={ VIDEO_URL }
				poster={ posterUrl }
				aria-label={ __( 'See the WordPress Agent in action' ) }
				muted
				loop
				playsInline
				onPlay={ () => setIsPlaying( true ) }
				onPause={ () => setIsPlaying( false ) }
				onError={ () => setHasFailed( true ) }
			/>
			{ /* A video that cannot load has nothing to play or pause. */ }
			{ ! hasFailed && (
				<Button
					className="agent-discovery-callout__playback"
					variant="primary"
					size="compact"
					icon={ isPlaying ? pause : play }
					label={ isPlaying ? __( 'Pause video' ) : __( 'Play video' ) }
					onClick={ () =>
						isPlaying ? videoRef.current?.pause() : videoRef.current?.play()?.catch( () => {} )
					}
				/>
			) }
		</div>
	);
}

/**
 * The demo video's still under a play button, which opens the video in a dialog.
 */
function DemoVideo() {
	const [ isDialogOpen, setIsDialogOpen ] = useState( false );

	return (
		<div className="agent-discovery-callout__video">
			<img src={ posterUrl } alt="" />
			<Button
				className="agent-discovery-callout__play"
				variant="primary"
				icon={ play }
				label={ __( 'Play the demo video: See the WordPress Agent in action' ) }
				onClick={ ( event: React.MouseEvent< HTMLButtonElement > ) => {
					// Safari does not focus a button on click, and the dialog returns focus here when it closes.
					event.currentTarget.focus();
					setIsDialogOpen( true );
				} }
				__next40pxDefaultSize
			/>
			{ isDialogOpen && (
				<Modal
					title={ __( 'See the WordPress Agent in action' ) }
					size="large"
					onRequestClose={ () => setIsDialogOpen( false ) }
				>
					<DemoVideoPlayer />
				</Modal>
			) }
		</div>
	);
}

/**
 * Introduces the WordPress Agent to a Free site in the agent discovery treatment, in place
 * of the AI tools upgrade callout.
 */
export default function AgentDiscoveryCallout( { site }: { site: Site } ) {
	return (
		<Callout
			icon={ cloneElement( sparkle, { className: 'agent-discovery-callout__icon' } ) }
			title={ __( 'Meet the WordPress Agent' ) }
			titleAs="h3"
			description={
				<>
					<Text lineHeight="20px">
						{ __(
							'An AI agent, built right into your site. Ask it to refine your copy, update your design, or handle day-to-day tasks.'
						) }
					</Text>
					<Text lineHeight="20px">
						{ __(
							'One agent, wherever you’re already working: the editor, Telegram, or your inbox.'
						) }
					</Text>
				</>
			}
			actions={
				<>
					<UpsellCTAButton
						text={ __( 'Upgrade to use the WordPress Agent' ) }
						variant="primary"
						href={ getAgentDiscoveryUpgradeUrl( site ) }
						// Checkout treats a tab with an opener as its popup and won't navigate back.
						onClick={ () => {
							window.opener = null;
						} }
						upsellId="ai-tools"
						upsellFeatureId="ai-tools"
						tracksProperties={ { variation: AGENT_DISCOVERY_TREATMENT } }
					/>
					<Text variant="muted" size={ 12 } lineHeight="16px">
						{ __( 'Included in every paid plan, with a money-back guarantee.' ) }
					</Text>
				</>
			}
			image={ <DemoVideo /> }
		/>
	);
}
