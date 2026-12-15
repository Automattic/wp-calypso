import {
	Button,
	Dropdown,
	MenuGroup,
	MenuItem,
	NavigableMenu,
	TextControl,
	TextareaControl,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { check, chevronDown, Icon, plus } from '@wordpress/icons';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { getFontPairsStylesheetUrl } from 'calypso/site-starters/lib/customize-options';
import type { StarterCustomizationState } from 'calypso/site-starters/hooks/use-starter-customization';
import type {
	StarterCustomizeOptions,
	StarterFontPair,
} from 'calypso/site-starters/lib/customize-options';

import './style.scss';

type PickerProps< T extends { slug: string; name: string } > = {
	label: string;
	options: T[];
	value?: string;
	onChange: ( slug: string ) => void;
	renderLead: ( option: T ) => React.ReactNode;
};

/**
 * A full-width row naming the current choice, which opens the list of choices.
 */
function Picker< T extends { slug: string; name: string } >( {
	label,
	options,
	value,
	onChange,
	renderLead,
}: PickerProps< T > ) {
	const selected = options.find( ( { slug } ) => slug === value ) ?? options[ 0 ];

	if ( ! selected ) {
		return null;
	}

	return (
		<Dropdown
			className="site-starter-customize__picker"
			contentClassName="site-starter-customize__picker-popover"
			popoverProps={ { placement: 'bottom-start', resize: true } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<button
					type="button"
					className="site-starter-customize__picker-toggle"
					aria-haspopup="menu"
					aria-expanded={ isOpen }
					onClick={ onToggle }
				>
					<span className="site-starter-customize__lead">{ renderLead( selected ) }</span>
					<span className="site-starter-customize__picker-text">
						<span className="site-starter-customize__picker-label">{ label }</span>
						<span className="site-starter-customize__picker-value">{ selected.name }</span>
					</span>
					<Icon className="site-starter-customize__chevron" icon={ chevronDown } size={ 20 } />
				</button>
			) }
			renderContent={ ( { onClose } ) => (
				// A real menu: arrow keys move between the choices.
				<NavigableMenu aria-label={ label }>
					<MenuGroup label={ label }>
						{ options.map( ( option ) => (
							<MenuItem
								key={ option.slug }
								role="menuitemradio"
								isSelected={ option.slug === selected.slug }
								icon={ option.slug === selected.slug ? check : undefined }
								onClick={ () => {
									onChange( option.slug );
									onClose();
								} }
							>
								<span className="site-starter-customize__option">
									<span className="site-starter-customize__lead is-small">
										{ renderLead( option ) }
									</span>
									{ option.name }
								</span>
							</MenuItem>
						) ) }
					</MenuGroup>
				</NavigableMenu>
			) }
		/>
	);
}

function FontSample( { fontPair }: { fontPair: StarterFontPair } ) {
	// translators: A sample of a typeface, like the "Aa" in a font menu.
	const sample = __( 'Aa' );

	return (
		<span
			className="site-starter-customize__font-sample"
			style={ { fontFamily: `"${ fontPair.heading }"`, fontWeight: fontPair.headingWeight } }
			aria-hidden="true"
		>
			{ sample }
		</span>
	);
}

/**
 * Loads the heading fonts so each "Aa" is drawn in its own typeface.
 */
function useFontPairsStylesheet( fontPairs: StarterFontPair[] ) {
	const href = getFontPairsStylesheetUrl( fontPairs );

	useEffect( () => {
		if ( ! href ) {
			return;
		}

		const link = document.createElement( 'link' );
		link.rel = 'stylesheet';
		link.href = href;
		document.head.appendChild( link );
		return () => link.remove();
	}, [ href ] );
}

type StarterCustomizeProps = {
	options: StarterCustomizeOptions;
	customization: StarterCustomizationState;
	className?: string;
};

/**
 * The visitor's own details for their copy of the starter, and its content, fonts and colors.
 */
export function StarterCustomize( { options, customization, className }: StarterCustomizeProps ) {
	const { values, update } = customization;
	const [ isDetailsOpen, setIsDetailsOpen ] = useState( !! values.details );
	useFontPairsStylesheet( options.fontPairs );

	return (
		<div className={ clsx( 'site-starter-customize', className ) }>
			<TextControl
				__next40pxDefaultSize
				label={ __( 'Site title' ) }
				value={ values.siteTitle }
				onChange={ ( siteTitle ) => update( { siteTitle } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				label={ __( 'Heading' ) }
				value={ values.heading }
				onChange={ ( heading ) => update( { heading } ) }
			/>

			{ isDetailsOpen ? (
				<TextareaControl
					label={ __( 'More details' ) }
					value={ values.details }
					onChange={ ( details ) => update( { details } ) }
					rows={ 7 }
					placeholder={ __(
						'Who is the site for? What should visitors do first? Any pages you need beyond the basics? How should it feel? For example: a small bakery taking weekend pre-orders, warm and simple, with a menu page.'
					) }
				/>
			) : (
				<Button
					className="site-starter-customize__add-details"
					variant="link"
					icon={ plus }
					onClick={ () => setIsDetailsOpen( true ) }
				>
					{ __( 'Add more details' ) }
				</Button>
			) }

			{ ( options.contentPacks.length > 0 || options.fontPairs.length > 0 ) && (
				<div className="site-starter-customize__pickers">
					<Picker
						label={ __( 'Content' ) }
						options={ options.contentPacks }
						value={ values.contentPack }
						onChange={ ( contentPack ) => update( { contentPack } ) }
						renderLead={ ( pack ) => <img src={ pack.image } alt="" /> }
					/>
					<Picker
						label={ __( 'Fonts' ) }
						options={ options.fontPairs }
						value={ values.fontPair }
						onChange={ ( fontPair ) => update( { fontPair } ) }
						renderLead={ ( fontPair ) => <FontSample fontPair={ fontPair } /> }
					/>
				</div>
			) }

			{ options.palettes.length > 0 && (
				<fieldset className="site-starter-customize__colors">
					<legend>{ __( 'Colors' ) }</legend>
					<div className="site-starter-customize__swatches">
						{ options.palettes.map( ( palette ) => (
							<Button
								key={ palette.slug }
								className="site-starter-customize__swatch"
								label={ palette.name }
								showTooltip
								aria-pressed={ palette.slug === values.palette }
								onClick={ () => update( { palette: palette.slug } ) }
							>
								<span
									className="site-starter-customize__swatch-dot"
									style={ {
										background: `linear-gradient(90deg, ${ palette.background } 50%, transparent 50%), linear-gradient(${ palette.foreground } 50%, ${ palette.accent } 50%)`,
									} }
								/>
							</Button>
						) ) }
					</div>
				</fieldset>
			) }
		</div>
	);
}
