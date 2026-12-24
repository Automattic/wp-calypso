import { Button, Modal } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { useState } from 'react';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';

export type ScreenShotsTimeLine = {
	data: string;
	timing: number;
};

type ScreenshotTimelineProps = { screenshots: ScreenShotsTimeLine[] };

type OverlayState = {
	isOpen: boolean;
	screenshot?: ScreenShotsTimeLine;
	timing?: string;
};

export default function ScreenshotTimeline( { screenshots }: ScreenshotTimelineProps ) {
	const [ selectedScreenshot, setSelectedScreenshot ] = useState< OverlayState >( {
		isOpen: false,
	} );
	if ( ! screenshots || ! screenshots.length ) {
		return null;
	}

	return (
		<Card>
			<CardBody style={ { paddingInlineEnd: '0' } }>
				<Stack direction="column" gap="lg">
					<Heading level={ 2 } variant="heading-lg">
						{ __( 'Page load timeline' ) }
					</Heading>
					{ selectedScreenshot.isOpen && selectedScreenshot.screenshot && (
						<Modal
							__experimentalHideHeader
							onRequestClose={ () => setSelectedScreenshot( { isOpen: false } ) }
							contentLabel={ __( 'Screenshot preview' ) }
						>
							<img
								style={ { width: '100%', height: 'auto' } }
								alt={ selectedScreenshot.timing }
								src={ selectedScreenshot.screenshot.data }
							/>
						</Modal>
					) }
					<div style={ { overflowX: 'auto', overflowY: 'hidden' } }>
						<Stack gap="lg" align="center" justify="flex-start">
							{ screenshots.map( ( screenshot, index ) => {
								const timing = `${ ( screenshot.timing / 1000 ).toFixed( 1 ) }s`;
								return (
									<Stack
										direction="column"
										gap="sm"
										align="center"
										justify="center"
										style={ {
											width: '100px',
											flexShrink: 0,
											padding: '2px', // Accomodate button focus box-shadow
											paddingInlineEnd: index === screenshots.length - 1 ? '16px' : '0',
										} }
										key={ index }
									>
										<Card>
											<Button
												variant="link"
												onClick={ () =>
													setSelectedScreenshot( {
														isOpen: true,
														screenshot: screenshot,
														timing: timing,
													} )
												}
												style={ {
													display: 'block',
													width: '100%',
												} }
												aria-label={ sprintf(
													/* translators: %s is the timing */
													__( 'View screenshot at %s' ),
													timing
												) }
											>
												<img
													style={ {
														display: 'block',
														width: '100%',
														borderRadius: '7px',
													} }
													alt={ timing }
													src={ screenshot.data }
												/>
											</Button>
										</Card>
										<Text variant="body-sm" tone="muted">
											{ timing }
										</Text>
									</Stack>
								);
							} ) }
						</Stack>
					</div>
				</Stack>
			</CardBody>
		</Card>
	);
}
