import clsx from 'clsx';

import './style.scss';

/** The tick list of what an offer includes. Sits on an `offers-theme` surface. */
export function OfferPerks( {
	perks,
	size = 'large',
	className,
}: {
	perks: string[];
	size?: 'small' | 'large';
	className?: string;
} ) {
	return (
		<ul className={ clsx( 'offers-perks', `offers-perks--${ size }`, className ) }>
			{ perks.map( ( perk ) => (
				<li key={ perk }>
					<span className="offers-perks__tick" aria-hidden="true">
						<svg viewBox="0 0 16 16" focusable="false">
							<path d="M3.5 8.5 6.75 11.5 12.5 5" />
						</svg>
					</span>
					<span>{ perk }</span>
				</li>
			) ) }
		</ul>
	);
}
