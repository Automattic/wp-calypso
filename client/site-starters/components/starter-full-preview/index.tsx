import { useWindowDimensions } from '@automattic/viewport';
import { Button, Modal } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft } from '@wordpress/icons';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import {
	PreviewDeviceToggle,
	StarterPreviewDock,
	type PreviewDevice,
} from 'calypso/site-starters/components/starter-preview-dock';
import { StarterPrompt } from 'calypso/site-starters/components/starter-prompt';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';

import './style.scss';

type StarterFullPreviewProps = {
	slug: string;
	title: string;
	src: string;
	prompt: string;
	device: PreviewDevice;
	onDeviceChange: ( device: PreviewDevice ) => void;
	customization: StarterCustomizationState;
	onClose: () => void;
};

/**
 * The preview site filling the window, to browse like the real thing. A small bar in the corner goes
 * back, hands the prompt to your AI, or starts.
 */
export function StarterFullPreview( {
	slug,
	title,
	src,
	prompt,
	device,
	onDeviceChange,
	customization,
	onClose,
}: StarterFullPreviewProps ) {
	const { width } = useWindowDimensions();
	// On a narrow screen a full-width iframe would still render the mobile layout.
	const desktopWidth = 1024;
	const scale = device === 'desktop' && width > 0 ? Math.min( 1, width / desktopWidth ) : 1;

	// Modal traps focus, returns it on close, closes on Escape (unless a dropdown inside took it) and
	// stops the page behind from scrolling.
	return (
		<Modal
			className="site-starter-full-preview"
			overlayClassName="site-starter-full-preview__overlay"
			__experimentalHideHeader
			isFullScreen
			shouldCloseOnClickOutside={ false }
			contentLabel={ sprintf(
				/* translators: %s is the starter's name, e.g. "Design studio". */
				__( 'Full preview of %s' ),
				title
			) }
			onRequestClose={ onClose }
		>
			<div className="site-starter-full-preview__viewport" data-device={ device }>
				<iframe
					className="site-starter-full-preview__frame"
					style={
						scale < 1
							? { width: desktopWidth, height: `${ 100 / scale }%`, transform: `scale(${ scale })` }
							: undefined
					}
					src={ src }
					title={ sprintf(
						/* translators: %s is the starter's name, e.g. "Design studio". */
						__( 'Preview of %s' ),
						title
					) }
				/>
			</div>

			<StarterPreviewDock className="site-starter-full-preview__dock">
				<div className="site-starter-full-preview__bar">
					<Button
						__next40pxDefaultSize
						icon={ arrowLeft }
						label={ sprintf(
							/* translators: %s is the starter's name, e.g. "Design studio". */
							__( 'Back to %s' ),
							title
						) }
						showTooltip
						onClick={ onClose }
					/>
					<PreviewDeviceToggle device={ device } onChange={ onDeviceChange } />
					<StarterPrompt className="site-starter-full-preview__ask" prompt={ prompt } />
					<StarterActions
						className="site-starter-full-preview__start"
						slug={ slug }
						customization={ customization.values }
					/>
				</div>
			</StarterPreviewDock>
		</Modal>
	);
}
