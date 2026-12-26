import { Button, VisuallyHidden } from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Stack } from '@wordpress/ui';
import { Card, CardBody } from '../../../../components/card';
import { Heading } from '../../../../components/heading';
import { Text } from '../../../../components/text';

export interface SummaryItem {
	label: string;
	value: string;
	step: number;
	stepLabel: string;
}

/**
 * What the rule will be so far. An item links back to its step once the visitor has
 * moved past it.
 */
export default function SummaryPanel( {
	items,
	currentStep,
	firstStep,
	disabled,
	onStepClick,
}: {
	items: SummaryItem[];
	currentStep: number;
	firstStep: number;
	disabled?: boolean;
	onStepClick: ( step: number ) => void;
} ) {
	return (
		<Card>
			<CardBody>
				<Stack direction="column" gap="lg">
					<Heading level={ 2 } variant="heading-lg">
						{ __( 'Summary' ) }
					</Heading>
					<Stack direction="column" gap="lg" render={ <dl /> }>
						{ items.map( ( item ) => {
							const canGoBack = item.step < currentStep && item.step >= firstStep;
							return (
								<Stack direction="column" gap="xs" key={ item.label }>
									<Text variant="body-sm" tone="muted" render={ <dt /> }>
										{ item.label }
									</Text>
									<dd style={ { margin: 0 } }>
										{ canGoBack ? (
											<Button
												variant="link"
												disabled={ disabled }
												accessibleWhenDisabled
												onClick={ () => onStepClick( item.step ) }
											>
												{ item.value }
												<VisuallyHidden>{ ` (${ item.stepLabel })` }</VisuallyHidden>
											</Button>
										) : (
											<Text>{ item.value }</Text>
										) }
									</dd>
								</Stack>
							);
						} ) }
					</Stack>
				</Stack>
			</CardBody>
		</Card>
	);
}
