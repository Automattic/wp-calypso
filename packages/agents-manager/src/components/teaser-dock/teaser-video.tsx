import { Button, Modal } from '@wordpress/components';
import { useRefEffect } from '@wordpress/compose';
import { useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { play } from '@wordpress/icons';

interface Props {
	/** The demo video. */
	url: string;
	/** The still under the play button, and the video's poster in the dialog. */
	posterUrl?: string;
}

/**
 * The teaser's demo video: its still under a play button, which opens the video
 * in a dialog, where it plays muted on a loop.
 */
export function TeaserVideo( { url, posterUrl }: Props ) {
	const [ isDialogOpen, setIsDialogOpen ] = useState( false );
	const title = __( 'See the WordPress Agent in action', __i18n_text_domain__ );
	const poster = posterUrl || undefined;

	// Not `autoplay`: Chrome pauses a muted `autoplay` video it judges out of view. A stable
	// ref, so a re-render never restarts it.
	const playOnMountRef = useRefEffect< HTMLVideoElement >( ( video ) => {
		// The browser's controls, so a video that didn't start, or that media keys or the system
		// paused, isn't left as a still with no way to play it.
		const showControls = () => {
			video.controls = true;
		};

		video.addEventListener( 'pause', showControls );
		video.play().catch( ( error ) => {
			// Closing the dialog before the video starts aborts it, which is no failure.
			if ( error instanceof Error && error.name === 'AbortError' ) {
				return;
			}
			// eslint-disable-next-line no-console
			console.error( '[AgentsManager] The teaser video did not play:', error );
			showControls();
		} );

		return () => video.removeEventListener( 'pause', showControls );
	}, [] );

	return (
		<>
			<p className="agents-manager-teaser__video-label">{ title }</p>
			<div className="agents-manager-teaser__video-frame">
				<video
					className="agents-manager-teaser__video"
					src={ url }
					poster={ poster }
					preload="metadata"
					muted
					aria-hidden="true"
				/>
				<Button
					className="agents-manager-teaser__play"
					variant="primary"
					icon={ play }
					label={ __(
						'Play the demo video: See the WordPress Agent in action',
						__i18n_text_domain__
					) }
					onClick={ ( event: React.MouseEvent< HTMLButtonElement > ) => {
						// So the dialog returns focus here: Safari and the floating panel's drag don't focus on click.
						event.currentTarget.focus();
						setIsDialogOpen( true );
					} }
					__next40pxDefaultSize
				/>
			</div>
			{ isDialogOpen && (
				<Modal
					title={ title }
					size="large"
					overlayClassName="agents-manager-teaser__dialog-overlay"
					onRequestClose={ () => setIsDialogOpen( false ) }
				>
					<video
						ref={ playOnMountRef }
						className="agents-manager-teaser__dialog-video"
						src={ url }
						poster={ poster }
						muted
						loop
						playsInline
					/>
				</Modal>
			) }
		</>
	);
}
