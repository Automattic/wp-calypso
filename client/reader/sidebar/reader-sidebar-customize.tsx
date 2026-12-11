import { isEnabled } from '@automattic/calypso-config';
import {
	Button,
	Dropdown,
	ToggleControl,
	__experimentalText as Text,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { settings } from '@wordpress/icons';
import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import { useId } from 'react';
import type { HideableSidebarSection } from './use-hidden-sidebar-sections';

interface ReaderSidebarCustomizeProps {
	hiddenSections: readonly HideableSidebarSection[];
	isReady: boolean;
	onToggleSectionHidden: ( section: HideableSidebarSection, hidden: boolean ) => void;
}

export function ReaderSidebarCustomize( {
	hiddenSections,
	isReady,
	onToggleSectionHidden,
}: ReaderSidebarCustomizeProps ) {
	const translate = useTranslate();
	const headingId = useId();

	const sections: Array< { key: HideableSidebarSection; label: string } > = [];

	if ( isEnabled( 'reader/social' ) ) {
		sections.push( { key: 'social', label: String( translate( 'Social feeds' ) ) } );
	}
	sections.push( { key: 'lists', label: String( translate( 'Lists' ) ) } );
	sections.push( { key: 'tags', label: String( translate( 'Tags' ) ) } );

	return (
		<Dropdown
			popoverProps={ {
				className: 'reader-sidebar-customize__popover',
				placement: 'bottom-end',
				offset: 6,
			} }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					className={ clsx( 'reader-sidebar-customize__trigger', { 'is-opened': isOpen } ) }
					disabled={ ! isReady }
					icon={ settings }
					iconSize={ 16 }
					size="small"
					label={ String( translate( 'Customize sidebar' ) ) }
					showTooltip
					aria-expanded={ isOpen }
					onClick={ ( event: React.MouseEvent ) => {
						event.stopPropagation();
						onToggle();
					} }
				/>
			) }
			renderContent={ () => (
				// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
				<div
					className="reader-sidebar-customize__content"
					onClick={ ( event ) => event.stopPropagation() }
				>
					<VStack role="group" aria-labelledby={ headingId } spacing={ 3 }>
						<Text id={ headingId } weight={ 600 } size={ 13 }>
							{ translate( 'Show in sidebar' ) }
						</Text>
						{ sections.map( ( { key, label } ) => (
							<ToggleControl
								key={ key }
								__nextHasNoMarginBottom
								label={ label }
								checked={ ! hiddenSections.includes( key ) }
								onChange={ ( isVisible ) => onToggleSectionHidden( key, ! isVisible ) }
							/>
						) ) }
					</VStack>
				</div>
			) }
		/>
	);
}
