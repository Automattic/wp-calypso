import { Icon } from '@wordpress/components';
import { useViewportMatch } from '@wordpress/compose';
import { __, sprintf } from '@wordpress/i18n';
import { check } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Card, CardBody, CardDivider, CardHeader } from '../../../../components/card';
import { SectionHeader } from '../../../../components/section-header';
import { Text } from '../../../../components/text';
import type { ReactNode } from 'react';

interface SelectedPlanCardProps {
	/** What is selected, e.g. "3 WordPress.com sites" or the plan name. */
	label: ReactNode;
	price: ReactNode;
	/** Supporting lines under the price. */
	notes?: ReactNode;
	action: ReactNode;
	footnote?: ReactNode;
	/** The reassurance line under the divider, e.g. "Cancel anytime." */
	assurance?: ReactNode;
	/** The monthly price on its own, for the buy bar on phones. */
	compactPrice?: string;
}

/**
 * The purchase rail: what is selected, what it costs, and the call to action.
 * On phones the rail comes after the steps, so a bar at the bottom of the
 * screen carries the same action until the card scrolls into view.
 */
export default function SelectedPlanCard( {
	label,
	price,
	notes,
	action,
	footnote,
	assurance,
	compactPrice,
}: SelectedPlanCardProps ) {
	const isSmallScreen = useViewportMatch( 'small', '<' );
	const cardRef = useRef< HTMLDivElement >( null );
	const [ isCardInView, setIsCardInView ] = useState( false );

	useEffect( () => {
		if ( ! isSmallScreen || ! cardRef.current ) {
			return;
		}
		const observer = new IntersectionObserver( ( [ entry ] ) =>
			setIsCardInView( entry.isIntersecting )
		);
		observer.observe( cardRef.current );
		return () => observer.disconnect();
	}, [ isSmallScreen ] );

	return (
		<>
			{ isSmallScreen &&
				! isCardInView &&
				createPortal(
					<Stack
						gap="md"
						align="center"
						justify="space-between"
						wrap="wrap"
						className="dashboard-marketplace-hosting__buy-bar"
					>
						<Stack direction="column" className="dashboard-marketplace-hosting__buy-bar-text">
							<Text variant="heading-md" truncate>
								{ label }
							</Text>
							{ compactPrice && (
								<Text tone="muted" truncate>
									{ sprintf(
										/* translators: %s is a monthly price, e.g. "US$20.83". */
										__( '%s/month' ),
										compactPrice
									) }
								</Text>
							) }
						</Stack>
						{ action }
					</Stack>,
					document.body
				) }
			<Card ref={ cardRef }>
				<CardHeader>
					<SectionHeader level={ 3 } title={ __( 'Currently selected' ) } />
				</CardHeader>
				<CardBody>
					<Stack direction="column" gap="lg" align="stretch">
						<Stack direction="column" gap="sm">
							<Text>{ label }</Text>
							{ price }
							{ notes }
						</Stack>
						{ action }
						{ footnote }
						{ assurance && (
							<>
								<CardDivider />
								<Stack gap="sm" align="center" justify="flex-start">
									<Icon icon={ check } className="dashboard-marketplace-hosting__rail-check" />
									<Text tone="muted">{ assurance }</Text>
								</Stack>
							</>
						) }
					</Stack>
				</CardBody>
			</Card>
		</>
	);
}
