import { Button, Modal } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { close } from '@wordpress/icons';
import { StarterActions } from 'calypso/site-starters/components/starter-actions';
import { StarterCustomize } from 'calypso/site-starters/components/starter-customize';
import { StarterPreview } from 'calypso/site-starters/components/starter-preview';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';
import type { StarterCustomizeOptions } from 'calypso/site-starters/lib/customize-options';

import './style.scss';

type StarterCustomizeDrawerProps = {
	slug: string;
	title: string;
	previewSrc?: string;
	options: StarterCustomizeOptions;
	customization: StarterCustomizationState;
	onClose: () => void;
};

/**
 * On a phone, the Customize panel as a sheet from the bottom, with the preview pinned above it so
 * each change shows as it's made.
 */
export function StarterCustomizeDrawer( {
	slug,
	title,
	previewSrc,
	options,
	customization,
	onClose,
}: StarterCustomizeDrawerProps ) {
	// Modal traps focus, returns it on close, closes on Escape and stops the page behind scrolling.
	return (
		<Modal
			className="site-starter-customize-drawer"
			overlayClassName="site-starter-customize-drawer__overlay"
			__experimentalHideHeader
			isFullScreen
			shouldCloseOnClickOutside={ false }
			contentLabel={ __( 'Customize' ) }
			onRequestClose={ onClose }
		>
			{ previewSrc && (
				<StarterPreview
					className="site-starter-customize-drawer__preview"
					src={ previewSrc }
					title={ title }
					// On a phone there's no hover: the site itself scrolls above the sheet.
					interactive
				/>
			) }

			<div className="site-starter-customize-drawer__sheet">
				<div className="site-starter-customize-drawer__header">
					<h2>{ __( 'Customize' ) }</h2>
					<Button icon={ close } label={ __( 'Close Customize' ) } onClick={ onClose } />
				</div>
				<div className="site-starter-customize-drawer__body">
					<StarterCustomize options={ options } customization={ customization } />
				</div>
				<div className="site-starter-customize-drawer__footer">
					<StarterActions slug={ slug } customization={ customization.values } />
				</div>
			</div>
		</Modal>
	);
}
