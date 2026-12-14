import {
	Button,
	VisuallyHidden,
	__experimentalHeading as Heading,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import { Card, CardBody } from '../../../../components/card';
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
				<VStack spacing={ 4 }>
					<Heading level={ 2 } size={ 15 } weight={ 500 }>
						{ __( 'Summary' ) }
					</Heading>
					<VStack as="dl" spacing={ 4 }>
						{ items.map( ( item ) => {
							const canGoBack = item.step < currentStep && item.step >= firstStep;
							return (
								<VStack key={ item.label } spacing={ 1 }>
									<Text as="dt" variant="muted" size={ 12 }>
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
								</VStack>
							);
						} ) }
					</VStack>
				</VStack>
			</CardBody>
		</Card>
	);
}
