import {
	__experimentalHeading as Heading,
	__experimentalText as Text,
	Button,
	Popover,
} from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { info } from '@wordpress/icons';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody } from '../card';
import { TextBlur } from '../text-blur';
import type { ReactNode } from 'react';

import './style.scss';

interface ConsolidatedStatCardProps {
	value: string | number;
	footerText: string;
	footerAction?: ReactNode;
	popoverTitle?: string;
	popoverContent?: ReactNode;
	isLoading?: boolean;
}

export default function ConsolidatedStatCard( {
	value,
	footerText,
	footerAction,
	popoverTitle,
	popoverContent,
	isLoading = false,
}: ConsolidatedStatCardProps ) {
	const [ showPopover, setShowPopover ] = useState( false );
	const [ infoAnchor, setInfoAnchor ] = useState< HTMLButtonElement | null >( null );

	return (
		<Card className="consolidated-stat-card">
			<CardBody>
				<Stack direction="column" gap="sm">
					<Heading level={ 2 } size={ 20 } weight={ 500 }>
						<TextBlur isBlurred={ isLoading } length={ 8 }>
							{ value }
						</TextBlur>
					</Heading>
					<Stack gap="xs" align="center" justify="flex-start">
						<Text variant="muted">{ footerText }</Text>
						{ popoverContent && (
							<>
								<Button
									size="small"
									icon={ info }
									iconSize={ 18 }
									ref={ setInfoAnchor }
									title={ __( 'Click to learn more' ) }
									aria-label={
										popoverTitle
											? sprintf(
													/* translators: %s is the name of the stat, e.g. "Total payouts" */
													__( 'Learn more about %s' ),
													popoverTitle
												)
											: __( 'Learn more' )
									}
									onClick={ () => setShowPopover( ( visible ) => ! visible ) }
								/>
								{ showPopover && (
									<Popover
										anchor={ infoAnchor }
										placement="bottom"
										offset={ 12 }
										shift
										resize={ false }
										focusOnMount
										onFocusOutside={ () => setShowPopover( false ) }
									>
										<div className="consolidated-stat-card__popover-content">
											{ popoverContent }
										</div>
									</Popover>
								) }
							</>
						) }
					</Stack>
					{ footerAction && (
						// VStack stretches its children, which would centre the button's label.
						<Stack gap="sm" align="center" justify="flex-start">
							{ footerAction }
						</Stack>
					) }
				</Stack>
			</CardBody>
		</Card>
	);
}
