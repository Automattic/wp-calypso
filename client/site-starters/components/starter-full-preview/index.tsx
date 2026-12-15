import { Button, Modal } from '@wordpress/components';
import { useId, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { arrowLeft, close, settings } from '@wordpress/icons';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterCustomize } from 'calypso/site-starters/components/starter-customize';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';
import type { StarterCustomizeOptions } from 'calypso/site-starters/lib/customize-options';

import './style.scss';

type StarterFullPreviewProps = {
	slug: string;
	title: string;
	src: string;
	options: StarterCustomizeOptions;
	customization: StarterCustomizationState;
	onClose: () => void;
};

/**
 * The preview site filling the window, to browse like the real thing. A small bar in the corner goes
 * back, opens the Customize panel on top of it, or starts.
 */
export function StarterFullPreview( {
	slug,
	title,
	src,
	options,
	customization,
	onClose,
}: StarterFullPreviewProps ) {
	const [ isCustomizing, setIsCustomizing ] = useState( false );
	const panelId = useId();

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
			<iframe
				className="site-starter-full-preview__frame"
				src={ src }
				title={ sprintf(
					/* translators: %s is the starter's name, e.g. "Design studio". */
					__( 'Preview of %s' ),
					title
				) }
			/>

			<div
				className={
					isCustomizing
						? 'site-starter-full-preview__dock is-customizing'
						: 'site-starter-full-preview__dock'
				}
			>
				{ isCustomizing && (
					<div className="site-starter-full-preview__panel" id={ panelId }>
						<div className="site-starter-full-preview__panel-header">
							<h2>{ __( 'Customize' ) }</h2>
							<Button
								icon={ close }
								label={ __( 'Close Customize' ) }
								onClick={ () => setIsCustomizing( false ) }
							/>
						</div>
						<StarterCustomize options={ options } customization={ customization } />
					</div>
				) }

				<div className="site-starter-full-preview__bar">
					<Button
						icon={ arrowLeft }
						label={ sprintf(
							/* translators: %s is the starter's name, e.g. "Design studio". */
							__( 'Back to %s' ),
							title
						) }
						showTooltip
						onClick={ onClose }
					/>
					<Button
						icon={ settings }
						label={ __( 'Customize' ) }
						showTooltip
						isPressed={ isCustomizing }
						aria-expanded={ isCustomizing }
						aria-controls={ isCustomizing ? panelId : undefined }
						onClick={ () => setIsCustomizing( ! isCustomizing ) }
					/>
					<StarterActions
						className="site-starter-full-preview__start"
						slug={ slug }
						customization={ customization.values }
					/>
				</div>
			</div>
		</Modal>
	);
}
