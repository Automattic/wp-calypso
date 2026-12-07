import clsx from 'clsx';
import type { ReactNode, JSX } from 'react';

import './style.scss';

export interface FeatureCard {
	id: string;
	/**
	 * Small brand mark shown before the title, as an image URL or an inline
	 * element. Decorative, since the title names the plugin.
	 */
	logo?: string | ReactNode;
	title: string;
	description: ReactNode;
}

export interface FeaturesSectionProps {
	cards: FeatureCard[];
	className?: string;
}

/**
 * The plugins on the site that use the connection, stacked one per row: a
 * small brand mark, the plugin's name and one line saying what the
 * connection gives it.
 */
export function FeaturesSection( { cards, className }: FeaturesSectionProps ): JSX.Element | null {
	if ( ! cards || cards.length === 0 ) {
		return null;
	}

	return (
		<ul className={ clsx( 'connect-screen-features-section', className ) }>
			{ cards.map( ( card ) => (
				<li key={ card.id } className="connect-screen-features-section__card">
					<div className="connect-screen-features-section__card-header">
						{ card.logo && (
							<span className="connect-screen-features-section__card-logo" aria-hidden="true">
								{ typeof card.logo === 'string' ? <img src={ card.logo } alt="" /> : card.logo }
							</span>
						) }
						<span className="connect-screen-features-section__card-title">{ card.title }</span>
					</div>
					<p className="connect-screen-features-section__card-description">{ card.description }</p>
				</li>
			) ) }
		</ul>
	);
}
