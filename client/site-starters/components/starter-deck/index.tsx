import clsx from 'clsx';
import type { ComponentPropsWithoutRef } from 'react';

import './style.scss';

type DeckProps = ComponentPropsWithoutRef< 'div' > & {
	cover?: ComponentPropsWithoutRef< 'img' >;
	size: number;
};

/** The grid card starts with the cover and adds pages as they load. */
export function StarterDeck( { className, cover, size, children, ...props }: DeckProps ) {
	const open = !! cover && size > 1;
	return (
		<div
			{ ...props }
			className={ clsx( 'site-starter-deck', className, { 'is-deck': open } ) }
			data-deck-size={ open ? size : undefined }
		>
			{ cover && <img className="site-starter-deck__cover" { ...cover } alt={ cover.alt ?? '' } /> }
			{ children }
			{ open && (
				// Reuse the same responsive image so the tint needs no additional asset.
				<img
					className="site-starter-deck__tint"
					src={ cover.src }
					srcSet={ cover.srcSet }
					sizes={ cover.sizes }
					alt=""
					aria-hidden="true"
				/>
			) }
		</div>
	);
}
