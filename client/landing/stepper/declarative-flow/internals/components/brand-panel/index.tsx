import clsx from 'clsx';
import { useTranslate } from 'i18n-calypso';
import type { ReactNode } from 'react';
import './style.scss';

// Examples from the AI website builder page and real themes from the logged-out homepage, sized
// for a card at 2x.
const aiExample = ( name: string ) =>
	`https://wordpress.com/wp-content/uploads/2026/10/ai-hero-card-${ name }.webp?w=640`;
const theme = ( name: string ) =>
	`https://wordpress.com/wp-content/uploads/2025/04/${ name }-desktop.webp?w=640`;

const WALL_COLUMNS = [
	[
		aiExample( '01-think-pieces' ),
		theme( 'stranger' ),
		aiExample( '04-ceramics' ),
		aiExample( '07-agency' ),
		aiExample( '10-travel-blog' ),
	],
	[
		aiExample( '02-tattoo' ),
		theme( 'dropp' ),
		aiExample( '05-bakery' ),
		aiExample( '08-paintings' ),
		aiExample( '11-pet-adoption' ),
	],
	[
		theme( 'alter' ),
		aiExample( '03-coffee' ),
		theme( 'clairevoyant' ),
		aiExample( '09-board-shop' ),
		aiExample( '06-portfolio' ),
	],
];

interface Props {
	headline?: ReactNode;
	description?: ReactNode;
	/** Shown in place of the wall of sites. */
	image?: string;
	className?: string;
}

export const BrandPanel = ( { headline, description, image, className }: Props ) => {
	const translate = useTranslate();

	return (
		<div className={ clsx( 'brand-panel', className ) }>
			<div className="brand-panel__content">
				{ image ? (
					<img className="brand-panel__image" src={ image } alt="" loading="lazy" />
				) : (
					<div className="brand-panel__wall-fade" aria-hidden="true">
						<div className="brand-panel__wall">
							{ WALL_COLUMNS.map( ( column, columnIndex ) => (
								<div className="brand-panel__column" key={ columnIndex }>
									{ /* An even number of times, so the drift loops without a jump, and enough to fill tall panels. */ }
									{ [ ...column, ...column, ...column, ...column ].map( ( src, cardIndex ) => (
										<img
											className="brand-panel__card"
											src={ src }
											alt=""
											loading="lazy"
											key={ cardIndex }
										/>
									) ) }
								</div>
							) ) }
						</div>
					</div>
				) }
				<div className="brand-panel__copy">
					<p className="brand-panel__headline">
						{ headline ?? translate( 'Millions of sites run on WordPress' ) }
					</p>
					<p className="brand-panel__description">
						{ description ??
							translate(
								'Launch a business, publish a blog, and manage your site with ChatGPT or Claude.'
							) }
					</p>
				</div>
			</div>
		</div>
	);
};
