import { Icon } from '@wordpress/icons';
import React from 'react';
import { DASHICON_ICONS } from './dashicon-icons';
/**
 * SidebarCustomIcon -
 *   Handles Dashicons, SVGs, React components, or image URLs and passes on the supplied props.
 *   Dashicons with an SVG replacement in `@wordpress/icons` are rendered as that SVG, like WordPress core does.
 *   Returns null if icon is not supplied or undefined.
 *   Adds className="sidebar__menu-icon" to the supplied className.
 *
 *   Purpose: To display a custom icon in the sidebar when using a
 *   source other than grid icons or material icons.
 */

const SidebarCustomIcon = ( { icon, ...rest } ) => {
	if ( ! icon ) {
		return null;
	}

	if ( React.isValidElement( icon ) ) {
		return icon;
	}

	if ( icon.indexOf( 'data:image' ) === 0 || icon.indexOf( 'http' ) === 0 ) {
		const isSVG = icon.indexOf( 'data:image/svg+xml' ) === 0;
		const imgStyle = `url("${ icon }")`;
		const imgStyles = {
			backgroundImage: imgStyle,
			...( isSVG ? { maskImage: imgStyle, WebkitMaskImage: imgStyle } : {} ),
		};

		return (
			<span
				className={ 'sidebar__menu-icon dashicons' + ( isSVG ? ' sidebar__menu-icon-img' : '' ) }
				aria-hidden
				{ ...rest }
				style={ imgStyles }
			/>
		);
	}

	const svgIcon = DASHICON_ICONS.get( icon );
	if ( svgIcon ) {
		return (
			<span className="sidebar__menu-icon sidebar__menu-icon-svg" aria-hidden { ...rest }>
				<Icon icon={ svgIcon } size={ 24 } />
			</span>
		);
	}

	return (
		<span className={ 'sidebar__menu-icon dashicons-before ' + icon } aria-hidden { ...rest } />
	);
};
export default SidebarCustomIcon;
