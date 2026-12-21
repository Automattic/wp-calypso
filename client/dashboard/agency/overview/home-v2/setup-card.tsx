import { Button } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Icon, pending } from '@wordpress/icons';
import { SectionHeader } from '../../../components/section-header';
import { Text } from '../../../components/text';
import type { ReactNode } from 'react';

/**
 * One small setup card: a title with an optional link beside it, a line about the job, and the
 * control that does it at the foot: a switch, an add button, a few slides, or a plain button.
 * Every card in a row is the same height, so the controls line up.
 */
export function SetupCard( {
	title,
	action,
	isWaiting,
	children,
	control,
}: {
	title: string;
	/** A link in the title row, like "Manage team". */
	action?: ReactNode;
	/** Something is in review: a warning mark before the title. */
	isWaiting?: boolean;
	/** The line about the job. */
	children: ReactNode;
	control?: ReactNode;
} ) {
	return (
		<li className="a4a-home-setup-card">
			<div className="a4a-home-setup-card__title">
				{ isWaiting && (
					<Icon className="a4a-home-setup-card__waiting" icon={ pending } size={ 20 } />
				) }
				<Text
					as="h4"
					size={ isWaiting ? 13 : 15 }
					weight={ 500 }
					lineHeight="20px"
					className={ isWaiting ? 'is-waiting' : undefined }
				>
					{ title }
				</Text>
				{ action && <span className="a4a-home-setup-card__action">{ action }</span> }
			</div>
			<Text as="p" size={ 13 } lineHeight="20px">
				{ children }
			</Text>
			{ control && <div className="a4a-home-setup-card__control">{ control }</div> }
		</li>
	);
}

/**
 * A titled row of setup cards, with a way back into the tour: what works while in review, and
 * the agency's own setup once approved. Four across, two by two, or one column; three cards
 * go three across.
 */
export function SetupSection( {
	title,
	count,
	onOpenTour,
	onItemClick,
	children,
}: {
	title: string;
	/** How many cards the row holds, for its columns. */
	count: number;
	onOpenTour?: () => void;
	onItemClick?: ( id: string ) => void;
	children: ReactNode;
} ) {
	return (
		<section className="a4a-home-setup">
			<SectionHeader
				level={ 3 }
				title={ title }
				actions={
					onOpenTour && (
						<Button
							variant="link"
							onClick={ () => {
								onItemClick?.( 'review-tour' );
								onOpenTour();
							} }
						>
							{ __( 'Take the tour again' ) }
						</Button>
					)
				}
			/>
			<ul className={ count === 3 ? 'a4a-home-setup__grid is-three' : 'a4a-home-setup__grid' }>
				{ children }
			</ul>
		</section>
	);
}
